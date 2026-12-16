import "server-only";

import { randomUUID } from "node:crypto";
import type { SmsCampaign } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  isOrangeSmsConfigured,
  OrangeApiError,
  sendOrangeSms,
} from "@/lib/sms/orange";
import { normalizeCotedIvoirePhone } from "@/lib/sms/phone";

const WORKER_ID = "orange-ci";
const LEASE_DURATION_MS = 2 * 60 * 1000;
const STALE_SEND_MS = 5 * 60 * 1000;
const BATCH_SIZE = 20;
const PARALLEL_SEND_LIMIT = 5;
const MAX_ATTEMPTS = 3;

const wait = (milliseconds: number) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

function abidjanHour(date: Date): number {
  const hour = new Intl.DateTimeFormat("en", {
    timeZone: "Africa/Abidjan",
    hour: "2-digit",
    hourCycle: "h23",
  })
    .formatToParts(date)
    .find((part) => part.type === "hour")?.value;
  return Number(hour);
}

function nextAllowedHour(date: Date): Date {
  const next = new Date(date);
  next.setUTCHours(6, 0, 0, 0);
  if (abidjanHour(date) >= 22) next.setUTCDate(next.getUTCDate() + 1);
  return next;
}

function isAllowedSendTime(date: Date): boolean {
  const hour = abidjanHour(date);
  return hour >= 6 && hour < 22;
}

async function acquireLease(): Promise<string | null> {
  const now = new Date();
  await prisma.smsWorkerLease.upsert({
    where: { id: WORKER_ID },
    create: { id: WORKER_ID },
    update: {},
  });
  const leaseId = randomUUID();
  const claimed = await prisma.smsWorkerLease.updateMany({
    where: {
      id: WORKER_ID,
      OR: [{ lockedUntil: null }, { lockedUntil: { lt: now } }],
    },
    data: {
      leaseId,
      lockedUntil: new Date(now.getTime() + LEASE_DURATION_MS),
    },
  });
  return claimed.count === 1 ? leaseId : null;
}

async function markInterruptedSendsUncertain(now: Date): Promise<number> {
  const stale = await prisma.smsCampaignRecipient.findMany({
    where: {
      status: "SENDING",
      updatedAt: { lt: new Date(now.getTime() - STALE_SEND_MS) },
    },
    select: {
      id: true,
      campaignId: true,
      normalizedPhone: true,
      attempts: true,
    },
    take: 100,
  });

  for (const recipient of stale) {
    await prisma.$transaction(async (transaction) => {
      const updated = await transaction.smsCampaignRecipient.updateMany({
        where: { id: recipient.id, status: "SENDING" },
        data: {
          status: "UNCERTAIN",
          errorCode: "WORKER_INTERRUPTED",
          errorMessage:
            "Le traitement a été interrompu après le début de l'envoi; aucune relance automatique.",
        },
      });
      if (updated.count) {
        await transaction.smsSendLog.create({
          data: {
            campaignId: recipient.campaignId,
            recipientId: recipient.id,
            normalizedPhone: recipient.normalizedPhone ?? "",
            status: "UNCERTAIN",
            errorCode: "WORKER_INTERRUPTED",
            errorMessage:
              "Résultat d'envoi inconnu après interruption du traitement.",
            attempt: recipient.attempts,
          },
        });
      }
    });
  }
  return stale.length;
}

async function userRecipientStillEligible(
  userId: string,
  normalizedPhone: string | null,
  campaign: Pick<SmsCampaign, "automatedCategory">,
): Promise<boolean> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      telephone: true,
      telephoneVerifiedAt: true,
      smsConsentAt: true,
      smsEnabled: true,
    },
  });
  const phone = user?.telephone
    ? normalizeCotedIvoirePhone(user.telephone)
    : null;
  if (
    !user?.smsEnabled ||
    !user.smsConsentAt ||
    !user.telephoneVerifiedAt ||
    !phone?.valid ||
    phone.normalizedPhone !== normalizedPhone
  ) {
    return false;
  }

  if (!campaign.automatedCategory) return true;
  const preference = await prisma.smsUserPreference.findUnique({
    where: {
      userId_category: { userId, category: campaign.automatedCategory },
    },
    select: { enabled: true },
  });
  return Boolean(preference?.enabled);
}

async function contactRecipientStillEligible(
  contactId: string,
  normalizedPhone: string | null,
  campaign: Pick<SmsCampaign, "automatedCategory">,
): Promise<boolean> {
  const contact = await prisma.smsParentContact.findUnique({
    where: { id: contactId },
    select: {
      originalPhone: true,
      verification: true,
      consentAt: true,
      smsEnabled: true,
    },
  });
  const phone = contact
    ? normalizeCotedIvoirePhone(contact.originalPhone)
    : null;
  if (
    !contact?.smsEnabled ||
    !contact.consentAt ||
    contact.verification !== "VERIFIED" ||
    !phone?.valid ||
    phone.normalizedPhone !== normalizedPhone
  ) {
    return false;
  }

  if (!campaign.automatedCategory) return true;
  const preference = await prisma.smsContactPreference.findUnique({
    where: {
      contactId_category: {
        contactId,
        category: campaign.automatedCategory,
      },
    },
    select: { enabled: true },
  });
  return Boolean(preference?.enabled);
}

async function recipientStillEligible(
  recipient: {
    userId: string | null;
    parentContactId: string | null;
    normalizedPhone: string | null;
  },
  campaign: Pick<SmsCampaign, "automatedCategory">,
): Promise<boolean> {
  if (recipient.userId) {
    return userRecipientStillEligible(
      recipient.userId,
      recipient.normalizedPhone,
      campaign,
    );
  }
  if (recipient.parentContactId) {
    return contactRecipientStillEligible(
      recipient.parentContactId,
      recipient.normalizedPhone,
      campaign,
    );
  }
  return true;
}

async function updateCampaignCounts(campaignId: string, now: Date) {
  const counts = await prisma.smsCampaignRecipient.groupBy({
    by: ["status"],
    where: { campaignId },
    _count: { _all: true },
  });
  const total = new Map(
    counts.map(({ status, _count }) => [status, _count._all]),
  );
  const queued = total.get("QUEUED") ?? 0;
  const sending = total.get("SENDING") ?? 0;
  const sent = total.get("SENT") ?? 0;
  const failed = total.get("FAILED") ?? 0;
  const uncertain = total.get("UNCERTAIN") ?? 0;
  const invalid = total.get("INVALID") ?? 0;
  const cancelled = total.get("CANCELLED") ?? 0;
  const complete = queued + sending === 0;
  const hasErrors = failed + uncertain + invalid + cancelled > 0;
  let status: SmsCampaign["status"] = "RUNNING";
  let completedAt: Date | null = null;
  if (complete) {
    completedAt = now;
    if (!hasErrors) {
      status = "COMPLETED";
    } else if (sent > 0) {
      status = "PARTIAL";
    } else {
      status = "FAILED";
    }
  }

  await prisma.smsCampaign.update({
    where: { id: campaignId },
    data: {
      sentCount: sent,
      successCount: sent,
      failedCount: failed,
      uncertainCount: uncertain,
      invalidCount: invalid,
      status,
      completedAt,
    },
  });
}

async function deferDailyLimit(
  recipient: { id: string; campaignId: string; attempts: number },
  normalizedPhone: string,
  now: Date,
) {
  const dayStart = new Date(now);
  dayStart.setUTCHours(0, 0, 0, 0);
  const sentToday = await prisma.smsSendLog.count({
    where: {
      normalizedPhone,
      status: { in: ["SENT", "UNCERTAIN"] },
      createdAt: { gte: dayStart },
    },
  });

  if (sentToday >= 3) {
    await prisma.smsCampaignRecipient.update({
      where: { id: recipient.id },
      data: {
        status: "QUEUED",
        nextAttemptAt: nextAllowedHour(now),
        errorCode: "DAILY_RECIPIENT_LIMIT",
        errorMessage: "Limite Orange de trois SMS par numéro et par jour.",
      },
    });
    return true;
  }
  return false;
}

async function recordSendFailure(
  recipient: {
    id: string;
    campaignId: string;
    attempts: number;
  },
  normalizedPhone: string,
  error: unknown,
) {
  const apiError =
    error instanceof OrangeApiError
      ? error
      : new OrangeApiError(
          "Erreur inattendue pendant l'envoi; résultat à vérifier.",
          null,
          null,
          true,
        );
  const retryable =
    apiError.status === 429 ||
    (apiError.status === null && !apiError.uncertain);
  const shouldRetry = retryable && recipient.attempts < MAX_ATTEMPTS;
  let status: "UNCERTAIN" | "QUEUED" | "FAILED";
  if (apiError.uncertain) {
    status = "UNCERTAIN";
  } else if (shouldRetry) {
    status = "QUEUED";
  } else {
    status = "FAILED";
  }
  const retryAt = new Date(
    Date.now() + Math.min(60, 2 ** recipient.attempts) * 1000,
  );
  await prisma.$transaction([
    prisma.smsCampaignRecipient.update({
      where: { id: recipient.id },
      data: {
        status,
        errorCode:
          apiError.providerCode ?? `ORANGE_${apiError.status ?? "NETWORK"}`,
        errorMessage: apiError.message,
        nextAttemptAt: shouldRetry ? retryAt : null,
      },
    }),
    prisma.smsSendLog.create({
      data: {
        campaignId: recipient.campaignId,
        recipientId: recipient.id,
        normalizedPhone,
        status,
        providerStatus: apiError.status?.toString(),
        errorCode: apiError.providerCode,
        errorMessage: apiError.message,
        attempt: recipient.attempts,
      },
    }),
  ]);
}

async function processRecipient(
  recipient: {
    id: string;
    campaignId: string;
    parentContactId: string | null;
    userId: string | null;
    phoneOriginal: string;
    normalizedPhone: string | null;
    attempts: number;
  },
  campaign: SmsCampaign,
) {
  const now = new Date();
  const normalized = normalizeCotedIvoirePhone(recipient.phoneOriginal);
  if (
    !normalized.valid ||
    normalized.normalizedPhone !== recipient.normalizedPhone
  ) {
    await prisma.smsCampaignRecipient.update({
      where: { id: recipient.id },
      data: {
        status: "INVALID",
        errorCode: "INVALID_PHONE",
        errorMessage: "Le numéro ne correspond plus au format Côte d'Ivoire.",
      },
    });
    return;
  }

  if (!(await recipientStillEligible(recipient, campaign))) {
    await prisma.smsCampaignRecipient.update({
      where: { id: recipient.id },
      data: {
        status: "CANCELLED",
        errorCode: "PREFERENCE_DISABLED",
        errorMessage:
          "Le contact a retiré son consentement ou désactivé les SMS avant l'envoi.",
      },
    });
    return;
  }

  if (Array.from(campaign.content).length > 160) {
    const errorMessage =
      "Le message dépasse la limite documentée de 160 caractères.";
    await prisma.$transaction([
      prisma.smsCampaignRecipient.update({
        where: { id: recipient.id },
        data: {
          status: "FAILED",
          errorCode: "MESSAGE_TOO_LONG",
          errorMessage,
        },
      }),
      prisma.smsSendLog.create({
        data: {
          campaignId: recipient.campaignId,
          recipientId: recipient.id,
          normalizedPhone: recipient.normalizedPhone ?? "",
          status: "FAILED",
          errorCode: "MESSAGE_TOO_LONG",
          errorMessage,
          attempt: recipient.attempts,
        },
      }),
    ]);
    return;
  }

  if (await deferDailyLimit(recipient, normalized.normalizedPhone, now)) return;

  try {
    const result = await sendOrangeSms(normalized, campaign.content);
    await prisma.$transaction([
      prisma.smsCampaignRecipient.update({
        where: { id: recipient.id },
        data: {
          status: "SENT",
          providerMessageId: result.providerMessageId,
          sentAt: result.acceptedAt,
          errorCode: null,
          errorMessage: null,
          nextAttemptAt: null,
        },
      }),
      prisma.smsSendLog.create({
        data: {
          campaignId: recipient.campaignId,
          recipientId: recipient.id,
          normalizedPhone: normalized.normalizedPhone,
          status: "SENT",
          providerStatus: "201",
          providerMessageId: result.providerMessageId,
          attempt: recipient.attempts,
        },
      }),
    ]);
  } catch (error) {
    await recordSendFailure(recipient, normalized.normalizedPhone, error);
  }
}

async function claimQueuedRecipients(
  campaignId: string,
  now: Date,
  count: number,
) {
  const candidates = await prisma.smsCampaignRecipient.findMany({
    where: {
      campaignId,
      status: "QUEUED",
      OR: [{ nextAttemptAt: null }, { nextAttemptAt: { lte: now } }],
    },
    orderBy: [{ nextAttemptAt: "asc" }, { createdAt: "asc" }],
    take: count,
  });
  const claimed = [];

  for (const candidate of candidates) {
    const updated = await prisma.smsCampaignRecipient.updateMany({
      where: { id: candidate.id, status: "QUEUED" },
      data: { status: "SENDING", attempts: { increment: 1 } },
    });
    if (updated.count === 1) {
      claimed.push({ ...candidate, attempts: candidate.attempts + 1 });
    }
  }
  return claimed;
}

type ClaimedRecipient = Awaited<
  ReturnType<typeof claimQueuedRecipients>
>[number];

async function keepUniquePhonesInGroup(group: ClaimedRecipient[]) {
  const phoneOwners = new Set<string>();
  const uniqueGroup: ClaimedRecipient[] = [];
  for (const recipient of group) {
    if (
      recipient.normalizedPhone &&
      phoneOwners.has(recipient.normalizedPhone)
    ) {
      await prisma.smsCampaignRecipient.update({
        where: { id: recipient.id },
        data: {
          status: "QUEUED",
          nextAttemptAt: new Date(Date.now() + 1000),
        },
      });
      continue;
    }
    if (recipient.normalizedPhone) {
      phoneOwners.add(recipient.normalizedPhone);
    }
    uniqueGroup.push(recipient);
  }
  return uniqueGroup;
}

async function processRecipientBatches(
  claimed: ClaimedRecipient[],
  campaign: SmsCampaign,
  initialLastSentAt: number,
) {
  let processed = 0;
  let lastSentAt = initialLastSentAt;
  for (let offset = 0; offset < claimed.length; offset += PARALLEL_SEND_LIMIT) {
    if (lastSentAt) {
      await wait(Math.max(0, 1000 - (Date.now() - lastSentAt)));
    }
    const group = claimed.slice(offset, offset + PARALLEL_SEND_LIMIT);
    const uniqueGroup = await keepUniquePhonesInGroup(group);
    lastSentAt = Date.now();
    await Promise.all(
      uniqueGroup.map((recipient) => processRecipient(recipient, campaign)),
    );
    processed += uniqueGroup.length;
  }
  return { processed, lastSentAt };
}

async function processCampaignBatch(
  campaign: SmsCampaign,
  remaining: number,
  lastSentAt: number,
) {
  const claimed = await claimQueuedRecipients(
    campaign.id,
    new Date(),
    remaining,
  );
  if (claimed.length === 0) {
    await updateCampaignCounts(campaign.id, new Date());
    return { claimedCount: 0, processed: 0, lastSentAt };
  }

  await prisma.smsCampaign.updateMany({
    where: { id: campaign.id, status: "WAITING" },
    data: { status: "RUNNING", startedAt: new Date() },
  });
  const batchResult = await processRecipientBatches(
    claimed,
    campaign,
    lastSentAt,
  );
  await updateCampaignCounts(campaign.id, new Date());
  return { claimedCount: claimed.length, ...batchResult };
}

export async function processSmsQueue(): Promise<{
  processed: number;
  interrupted: number;
}> {
  if (!isOrangeSmsConfigured()) return { processed: 0, interrupted: 0 };
  const leaseId = await acquireLease();
  if (!leaseId) return { processed: 0, interrupted: 0 };

  let processed = 0;
  let interrupted = 0;
  try {
    interrupted = await markInterruptedSendsUncertain(new Date());
    if (!isAllowedSendTime(new Date())) return { processed, interrupted };

    const campaigns = await prisma.smsCampaign.findMany({
      where: { status: { in: ["WAITING", "RUNNING"] } },
      orderBy: [{ createdAt: "asc" }],
      take: 20,
    });

    let remaining = BATCH_SIZE;
    let lastSentAt = 0;
    for (const campaign of campaigns) {
      if (remaining <= 0) break;
      const batch = await processCampaignBatch(campaign, remaining, lastSentAt);
      processed += batch.processed;
      remaining -= batch.claimedCount;
      lastSentAt = batch.lastSentAt;
    }

    return { processed, interrupted };
  } finally {
    await prisma.smsWorkerLease.updateMany({
      where: { id: WORKER_ID, leaseId },
      data: { leaseId: null, lockedUntil: null },
    });
  }
}
