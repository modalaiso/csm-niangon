import "server-only";

import { createHash } from "node:crypto";
import type { SmsAudienceType, SmsNotificationCategory } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { resolveSmsRecipients } from "@/lib/sms/recipients";

export interface CreateSmsCampaignInput {
  idempotencyKey: string;
  title: string;
  content: string;
  audienceType: SmsAudienceType;
  audienceIds: string[];
  manualPhones?: string[];
  createdById: string;
  postId?: string;
  category?: SmsNotificationCategory | null;
  queue: boolean;
}

function getInitialStatus(
  queue: boolean,
  hasRecipients: boolean,
  messageTooLong: boolean,
) {
  if (!queue) return "DRAFT" as const;
  if (!hasRecipients || messageTooLong) return "FAILED" as const;
  return "WAITING" as const;
}

function getFailureDetails(
  queue: boolean,
  hasRecipients: boolean,
  messageTooLong: boolean,
  recipientCount: number,
) {
  if (!queue || (hasRecipients && !messageTooLong)) return {};

  return {
    failedCount: messageTooLong ? recipientCount : 0,
    completedAt: new Date(),
  };
}

export async function createStoredSmsCampaign(input: CreateSmsCampaignInput) {
  const existing = await prisma.smsCampaign.findUnique({
    where: { idempotencyKey: input.idempotencyKey },
    select: {
      id: true,
      selectedCount: true,
      uniqueCount: true,
      invalidCount: true,
      status: true,
    },
  });
  if (existing) return existing;

  const resolution = await resolveSmsRecipients({
    audienceType: input.audienceType,
    audienceIds: input.audienceIds,
    manualPhones: input.manualPhones,
    category: input.category,
  });
  const hasRecipients = resolution.recipients.length > 0;
  const messageTooLong = Array.from(input.content).length > 160;
  const status = getInitialStatus(input.queue, hasRecipients, messageTooLong);
  const failureDetails = getFailureDetails(
    input.queue,
    hasRecipients,
    messageTooLong,
    resolution.recipients.length,
  );

  try {
    return await prisma.$transaction(async (transaction) => {
      const campaign = await transaction.smsCampaign.create({
        data: {
          idempotencyKey: input.idempotencyKey,
          title: input.title,
          content: input.content,
          audienceType: input.audienceType,
          audienceIds: input.audienceIds,
          createdById: input.createdById,
          postId: input.postId,
          automatedCategory: input.category,
          status,
          selectedCount: resolution.selectedCount,
          uniqueCount: resolution.recipients.length,
          invalidCount: resolution.rejected.length,
          ...failureDetails,
          recipients: {
            createMany: {
              data: [
                ...resolution.recipients.map((recipient) => ({
                  phoneOriginal: recipient.phoneOriginal,
                  normalizedPhone: recipient.normalizedPhone,
                  parentContactId: recipient.parentContactId,
                  userId: recipient.userId,
                  ...(messageTooLong
                    ? {
                        status: "FAILED" as const,
                        errorCode: "MESSAGE_TOO_LONG",
                        errorMessage:
                          "La limite documentée de l'API Orange est de 160 caractères.",
                      }
                    : {}),
                })),
                ...resolution.rejected.map((recipient) => ({
                  phoneOriginal: recipient.phoneOriginal,
                  normalizedPhone: null,
                  parentContactId: recipient.parentContactId,
                  status: "INVALID" as const,
                  errorCode: "INVALID_PHONE",
                  errorMessage: recipient.reason,
                })),
              ],
            },
          },
        },
        select: {
          id: true,
          selectedCount: true,
          uniqueCount: true,
          invalidCount: true,
          status: true,
        },
      });

      await transaction.smsAuditLog.create({
        data: {
          actorId: input.createdById,
          action: input.queue ? "CAMPAIGN_QUEUED" : "CAMPAIGN_CREATED",
          targetType: "SmsCampaign",
          targetId: campaign.id,
          metadata: {
            audienceType: input.audienceType,
            selectedCount: campaign.selectedCount,
            uniqueCount: campaign.uniqueCount,
            invalidCount: campaign.invalidCount,
          },
        },
      });
      return campaign;
    });
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "P2002") {
      const duplicate = await prisma.smsCampaign.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
        select: {
          id: true,
          selectedCount: true,
          uniqueCount: true,
          invalidCount: true,
          status: true,
        },
      });
      if (duplicate) return duplicate;
    }
    throw error;
  }
}

const POST_CATEGORY: Partial<Record<string, SmsNotificationCategory>> = {
  ACTU: "NEWS",
  ANNONCE: "ANNOUNCEMENT",
  INFO: "IMPORTANT_INFO",
};

export async function queueSmsForPublishedPost(
  postId: string,
  actorId: string,
): Promise<void> {
  const post = await prisma.post.findUnique({
    where: { id: postId },
    select: { id: true, type: true, title: true, status: true },
  });
  if (!post || post.status !== "PUBLISHED") return;

  const category = POST_CATEGORY[post.type];
  if (!category) return;

  const setting = await prisma.smsNotificationSetting.findUnique({
    where: { category },
    select: { enabled: true },
  });
  if (!setting?.enabled) return;

  const prefix: Record<string, string> = {
    ACTU: "Actualité",
    ANNONCE: "Annonce scolaire",
    INFO: "Information importante",
  };
  await createStoredSmsCampaign({
    idempotencyKey: `post:${post.id}:sms:v1`,
    title: post.title,
    content: `${prefix[post.type]} : ${post.title}`,
    audienceType: "ALL_PARENTS",
    audienceIds: [],
    createdById: actorId,
    postId,
    category,
    queue: true,
  });
}

export async function queueSmsForPublishedSchedule(
  classId: string,
  actorId: string,
): Promise<void> {
  const category: SmsNotificationCategory = "SCHEDULE_CHANGE";
  const setting = await prisma.smsNotificationSetting.findUnique({
    where: { category },
    select: { enabled: true },
  });
  if (!setting?.enabled) return;

  const schoolClass = await prisma.schoolClass.findUnique({
    where: { id: classId },
    select: {
      id: true,
      name: true,
      publishedAt: true,
      rows: {
        orderBy: { position: "asc" },
        select: {
          startTime: true,
          endTime: true,
          cells: {
            orderBy: { day: "asc" },
            select: { day: true, subject: { select: { name: true } } },
          },
        },
      },
    },
  });
  if (!schoolClass?.publishedAt) return;

  const scheduleVersion = createHash("sha256")
    .update(JSON.stringify(schoolClass.rows))
    .digest("hex");
  await createStoredSmsCampaign({
    idempotencyKey: `schedule:${schoolClass.id}:${scheduleVersion}`,
    title: `Emploi du temps — ${schoolClass.name}`,
    content: `Emploi du temps publié : ${schoolClass.name}. Consultez les détails sur la plateforme.`,
    audienceType: "CLASS",
    audienceIds: [schoolClass.id],
    createdById: actorId,
    category,
    queue: true,
  });
}
