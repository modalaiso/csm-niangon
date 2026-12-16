"use server";

import type {
  Prisma,
  SmsAudienceType,
  SmsNotificationCategory,
  SmsParentRelation,
  SmsVerificationStatus,
} from "@prisma/client";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAdminAuthContext } from "@/lib/auth/admin-guard";
import { prisma } from "@/lib/prisma";
import { createStoredSmsCampaign } from "@/lib/sms/campaigns";
import { SMS_NOTIFICATION_CATEGORIES } from "@/lib/sms/constants";
import { getOrangeSmsCredits, isOrangeSmsConfigured } from "@/lib/sms/orange";
import { describePhoneError, normalizeCotedIvoirePhone } from "@/lib/sms/phone";
import { resolveSmsRecipients } from "@/lib/sms/recipients";
import {
  sendSmsVerificationCode,
  verifySmsPhoneChallenge,
} from "@/lib/sms/verification";
import { createClient } from "@/lib/supabase/server";

const audienceTypes = [
  "ALL_PARENTS",
  "ALL_STUDENTS",
  "CLASS",
  "GROUP",
  "STUDENT_PARENTS",
  "TARGETED_USERS",
  "MANUAL",
] as const satisfies readonly SmsAudienceType[];

const campaignInputSchema = z.object({
  idempotencyKey: z.string().min(16).max(120),
  title: z.string().trim().min(3).max(140),
  content: z.string().trim().min(1).max(160),
  audienceType: z.enum(audienceTypes),
  audienceIds: z.array(z.string().min(1).max(100)).max(1000),
  manualPhones: z.array(z.string().max(80)).max(5000).optional(),
  confirmedConsent: z.boolean().optional(),
});

const contactInputSchema = z.object({
  id: z.string().optional(),
  displayName: z.string().trim().min(1).max(160),
  phone: z.string().trim().min(1).max(80),
  relation: z.enum(["FATHER", "MOTHER", "GUARDIAN", "OTHER"]),
  studentIds: z.array(z.string().min(1)).max(100),
  categoryPreferences: z.array(z.enum(SMS_NOTIFICATION_CATEGORIES)).max(9),
  consentConfirmed: z.boolean(),
});

function isPrismaUniqueError(error: unknown): boolean {
  return Boolean(
    error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "P2002",
  );
}

function utf16SafeTextLength(value: string): number {
  return Array.from(value).length;
}

export async function previewSmsAudience(input: unknown) {
  const auth = await getAdminAuthContext();
  if (!auth.ok) return { error: auth.error };

  const parsed = campaignInputSchema.safeParse(input);
  if (!parsed.success) return { error: "invalid" as const };
  if (parsed.data.audienceType === "MANUAL" && !parsed.data.confirmedConsent) {
    return { error: "consent_required" as const };
  }

  try {
    const result = await resolveSmsRecipients({
      audienceType: parsed.data.audienceType,
      audienceIds: parsed.data.audienceIds,
      manualPhones: parsed.data.manualPhones,
    });
    return {
      preview: {
        selectedCount: result.selectedCount,
        uniqueCount: result.recipients.length,
        invalidCount: result.rejected.length,
        rejected: result.rejected.slice(0, 100),
      },
    };
  } catch (error) {
    console.error("Erreur lors de l'aperçu des destinataires SMS:", error);
    return { error: "unknown" as const };
  }
}

export async function createSmsCampaign(input: unknown) {
  const auth = await getAdminAuthContext();
  if (!auth.ok) return { error: auth.error };

  const parsed = campaignInputSchema.safeParse(input);
  if (!parsed.success) return { error: "invalid" as const };
  const data = parsed.data;
  if (utf16SafeTextLength(data.content) > 160) {
    return { error: "message_too_long" as const };
  }
  if (data.audienceType === "MANUAL" && !data.confirmedConsent) {
    return { error: "consent_required" as const };
  }

  try {
    const campaign = await createStoredSmsCampaign({
      ...data,
      createdById: auth.user.id,
      queue: false,
    });
    revalidatePath("/admin/sms");
    return { success: true as const, campaign };
  } catch (error) {
    console.error("Erreur lors de la création de la campagne SMS:", error);
    return { error: "unknown" as const };
  }
}

export async function queueSmsCampaign(campaignId: string) {
  const auth = await getAdminAuthContext();
  if (!auth.ok) return { error: auth.error };
  if (typeof campaignId !== "string" || campaignId.length > 100) {
    return { error: "invalid" as const };
  }

  try {
    const campaign = await prisma.smsCampaign.findUnique({
      where: { id: campaignId },
      select: {
        id: true,
        status: true,
        content: true,
        uniqueCount: true,
        recipients: {
          where: { status: "QUEUED", normalizedPhone: { not: null } },
          select: { id: true },
          take: 1,
        },
      },
    });
    if (!campaign) return { error: "not_found" as const };
    if (campaign.status !== "DRAFT") return { error: "not_draft" as const };
    if (utf16SafeTextLength(campaign.content) > 160) {
      return { error: "message_too_long" as const };
    }
    if (!campaign.recipients.length) return { error: "no_recipients" as const };

    const queued = await prisma.smsCampaign.updateMany({
      where: { id: campaign.id, status: "DRAFT" },
      data: { status: "WAITING", scheduledAt: new Date() },
    });
    if (queued.count !== 1) return { error: "not_draft" as const };

    await prisma.smsAuditLog.create({
      data: {
        actorId: auth.user.id,
        action: "CAMPAIGN_QUEUED",
        targetType: "SmsCampaign",
        targetId: campaign.id,
        metadata: { uniqueCount: campaign.uniqueCount },
      },
    });
    revalidatePath("/admin/sms");
    return { success: true as const };
  } catch (error) {
    console.error("Erreur lors de la mise en file SMS:", error);
    return { error: "unknown" as const };
  }
}

export async function cancelSmsCampaign(campaignId: string) {
  const auth = await getAdminAuthContext();
  if (!auth.ok) return { error: auth.error };
  if (typeof campaignId !== "string" || campaignId.length > 100) {
    return { error: "invalid" as const };
  }

  try {
    const result = await prisma.$transaction(async (transaction) => {
      const campaign = await transaction.smsCampaign.findUnique({
        where: { id: campaignId },
        select: { id: true, status: true },
      });
      if (!campaign) return "not_found" as const;
      if (!["DRAFT", "WAITING", "RUNNING"].includes(campaign.status)) {
        return "not_cancellable" as const;
      }

      await transaction.smsCampaignRecipient.updateMany({
        where: { campaignId, status: "QUEUED" },
        data: { status: "CANCELLED" },
      });
      await transaction.smsCampaign.update({
        where: { id: campaignId },
        data: { status: "CANCELLED", completedAt: new Date() },
      });
      await transaction.smsAuditLog.create({
        data: {
          actorId: auth.user.id,
          action: "CAMPAIGN_CANCELLED",
          targetType: "SmsCampaign",
          targetId: campaignId,
        },
      });
      return "success" as const;
    });
    if (result !== "success") return { error: result };
    revalidatePath("/admin/sms");
    return { success: true as const };
  } catch (error) {
    console.error("Erreur lors de l'annulation de la campagne SMS:", error);
    return { error: "unknown" as const };
  }
}

export async function retryFailedSmsRecipients(campaignId: string) {
  const auth = await getAdminAuthContext();
  if (!auth.ok) return { error: auth.error };
  if (typeof campaignId !== "string" || campaignId.length > 100) {
    return { error: "invalid" as const };
  }

  try {
    const result = await prisma.smsCampaignRecipient.updateMany({
      where: {
        campaignId,
        status: "FAILED",
        errorCode: "ORANGE_429",
      },
      data: {
        status: "QUEUED",
        attempts: 0,
        nextAttemptAt: null,
        errorCode: null,
        errorMessage: null,
      },
    });
    if (!result.count) return { error: "no_retryable_failures" as const };
    await prisma.smsCampaign.update({
      where: { id: campaignId },
      data: { status: "WAITING", completedAt: null },
    });
    await prisma.smsAuditLog.create({
      data: {
        actorId: auth.user.id,
        action: "FAILED_RECIPIENTS_REQUEUED",
        targetType: "SmsCampaign",
        targetId: campaignId,
        metadata: { count: result.count },
      },
    });
    revalidatePath("/admin/sms");
    return { success: true as const, retried: result.count };
  } catch (error) {
    console.error("Erreur lors de la relance des SMS refusés:", error);
    return { error: "unknown" as const };
  }
}

export async function getSmsCampaignRecipients(campaignId: string, page = 1) {
  const auth = await getAdminAuthContext();
  if (!auth.ok) return { error: auth.error };
  if (
    typeof campaignId !== "string" ||
    campaignId.length > 100 ||
    !Number.isInteger(page) ||
    page < 1 ||
    page > 1000
  ) {
    return { error: "invalid" as const };
  }

  try {
    const [recipients, total] = await Promise.all([
      prisma.smsCampaignRecipient.findMany({
        where: { campaignId },
        orderBy: { createdAt: "asc" },
        skip: (page - 1) * 50,
        take: 50,
        select: {
          phoneOriginal: true,
          normalizedPhone: true,
          status: true,
          attempts: true,
          errorCode: true,
          errorMessage: true,
          sentAt: true,
          logs: {
            orderBy: { createdAt: "desc" },
            take: 1,
            select: {
              providerStatus: true,
              providerMessageId: true,
              createdAt: true,
            },
          },
        },
      }),
      prisma.smsCampaignRecipient.count({ where: { campaignId } }),
    ]);
    return { recipients, total, page, pageSize: 50 };
  } catch (error) {
    console.error("Erreur lors du chargement des destinataires SMS:", error);
    return { error: "unknown" as const };
  }
}

export async function updateSmsNotificationSettings(
  input: Partial<Record<SmsNotificationCategory, boolean>>,
) {
  const auth = await getAdminAuthContext();
  if (!auth.ok) return { error: auth.error };
  if (!input || typeof input !== "object") return { error: "invalid" as const };

  try {
    await prisma.$transaction(async (transaction) => {
      for (const category of SMS_NOTIFICATION_CATEGORIES) {
        const enabled = input[category] === true;
        await transaction.smsNotificationSetting.upsert({
          where: { category },
          create: { category, enabled },
          update: { enabled },
        });
      }
      await transaction.smsAuditLog.create({
        data: {
          actorId: auth.user.id,
          action: "NOTIFICATION_SETTINGS_UPDATED",
          targetType: "SmsNotificationSetting",
          metadata: input,
        },
      });
    });
    revalidatePath("/admin/sms");
    return { success: true as const };
  } catch (error) {
    console.error(
      "Erreur lors de l'enregistrement des préférences SMS:",
      error,
    );
    return { error: "unknown" as const };
  }
}

export async function refreshOrangeSmsCredits() {
  const auth = await getAdminAuthContext();
  if (!auth.ok) return { error: auth.error };
  if (!isOrangeSmsConfigured())
    return { error: "provider_not_configured" as const };

  try {
    const credits = await getOrangeSmsCredits();
    await prisma.smsProviderConfig.upsert({
      where: { id: "orange-ci" },
      create: {
        id: "orange-ci",
        enabled: true,
        creditBalance: credits.availableUnits,
        creditUpdatedAt: credits.refreshedAt,
        creditExpiresAt: credits.expiresAt,
      },
      update: {
        enabled: true,
        creditBalance: credits.availableUnits,
        creditUpdatedAt: credits.refreshedAt,
        creditExpiresAt: credits.expiresAt,
      },
    });
    revalidatePath("/admin/sms");
    return { success: true as const, credits };
  } catch (error) {
    console.error("Erreur lors de la lecture du solde Orange:", error);
    return { error: "provider_error" as const };
  }
}

type ExistingSmsParentContact = {
  id: string;
  normalizedPhone: string;
  verification: SmsVerificationStatus;
  verifiedAt: Date | null;
};

async function upsertSmsParentContact(
  transaction: Prisma.TransactionClient,
  current: ExistingSmsParentContact | null,
  data: z.infer<typeof contactInputSchema>,
  normalizedPhone: string,
  consentAt: Date | null,
  verified: boolean,
  phoneChanged: boolean,
  createdById: string,
) {
  if (!current) {
    return transaction.smsParentContact.create({
      data: {
        displayName: data.displayName,
        originalPhone: data.phone,
        normalizedPhone,
        relation: data.relation,
        createdById,
        consentAt,
        smsEnabled: false,
      },
      select: { id: true },
    });
  }

  return transaction.smsParentContact.update({
    where: { id: current.id },
    data: {
      displayName: data.displayName,
      originalPhone: data.phone,
      normalizedPhone,
      relation: data.relation,
      consentAt,
      smsEnabled: Boolean(consentAt && verified),
      verification: phoneChanged ? "UNVERIFIED" : current.verification,
      verifiedAt: phoneChanged ? null : current.verifiedAt,
    },
    select: { id: true },
  });
}

async function saveContactStudentLinks(
  transaction: Prisma.TransactionClient,
  contactId: string,
  data: z.infer<typeof contactInputSchema>,
) {
  await transaction.smsParentStudent.deleteMany({
    where: {
      parentContactId: contactId,
      ...(data.studentIds.length
        ? { studentId: { notIn: data.studentIds } }
        : {}),
    },
  });
  if (!data.studentIds.length) return;

  const students = await transaction.smsStudent.findMany({
    where: { id: { in: data.studentIds } },
    select: { id: true },
  });
  if (students.length !== new Set(data.studentIds).size) {
    throw new Error("Élève introuvable");
  }
  await transaction.smsParentStudent.createMany({
    data: data.studentIds.map((studentId) => ({
      parentContactId: contactId,
      studentId,
      relation: data.relation,
    })),
    skipDuplicates: true,
  });
  for (const studentId of data.studentIds) {
    await transaction.smsParentStudent.update({
      where: {
        parentContactId_studentId: {
          parentContactId: contactId,
          studentId,
        },
      },
      data: { relation: data.relation },
    });
  }
}

async function saveContactPreferences(
  transaction: Prisma.TransactionClient,
  contactId: string,
  data: z.infer<typeof contactInputSchema>,
) {
  for (const category of SMS_NOTIFICATION_CATEGORIES) {
    const enabled =
      data.consentConfirmed && data.categoryPreferences.includes(category);
    await transaction.smsContactPreference.upsert({
      where: { contactId_category: { contactId, category } },
      create: { contactId, category, enabled },
      update: { enabled },
    });
  }
}

export async function saveSmsParentContact(input: unknown) {
  const auth = await getAdminAuthContext();
  if (!auth.ok) return { error: auth.error };

  const parsed = contactInputSchema.safeParse(input);
  if (!parsed.success) return { error: "invalid" as const };
  const data = parsed.data;
  const phone = normalizeCotedIvoirePhone(data.phone);
  if (!phone.valid) return { error: phone.reason };

  try {
    const contactId = await prisma.$transaction(async (transaction) => {
      let current: ExistingSmsParentContact | null = null;
      if (data.id) {
        current = await transaction.smsParentContact.findUnique({
          where: { id: data.id },
          select: {
            id: true,
            normalizedPhone: true,
            verification: true,
            verifiedAt: true,
          },
        });
        if (!current) throw new Error("Contact introuvable");
      }

      const phoneChanged =
        current !== null && current.normalizedPhone !== phone.normalizedPhone;
      const verified = current?.verification === "VERIFIED" && !phoneChanged;
      const consentAt = data.consentConfirmed ? new Date() : null;
      const contact = await upsertSmsParentContact(
        transaction,
        current,
        data,
        phone.normalizedPhone,
        consentAt,
        verified,
        phoneChanged,
        auth.user.id,
      );
      await saveContactStudentLinks(transaction, contact.id, data);
      await saveContactPreferences(transaction, contact.id, data);

      await transaction.smsAuditLog.create({
        data: {
          actorId: auth.user.id,
          action: current === null ? "CONTACT_CREATED" : "CONTACT_UPDATED",
          targetType: "SmsParentContact",
          targetId: contact.id,
          metadata: {
            phoneChanged,
            linkedStudents: data.studentIds.length,
            consentConfirmed: data.consentConfirmed,
          },
        },
      });
      return contact.id;
    });

    revalidatePath("/admin/sms");
    return { success: true as const, contactId };
  } catch (error) {
    if (isPrismaUniqueError(error)) return { error: "duplicate" as const };
    console.error("Erreur lors de l'enregistrement du contact SMS:", error);
    return { error: "unknown" as const };
  }
}

export async function deleteSmsParentContact(contactId: string) {
  const auth = await getAdminAuthContext();
  if (!auth.ok) return { error: auth.error };
  if (typeof contactId !== "string" || contactId.length > 100) {
    return { error: "invalid" as const };
  }

  try {
    await prisma.$transaction([
      prisma.smsParentContact.delete({ where: { id: contactId } }),
      prisma.smsAuditLog.create({
        data: {
          actorId: auth.user.id,
          action: "CONTACT_DELETED",
          targetType: "SmsParentContact",
          targetId: contactId,
        },
      }),
    ]);
    revalidatePath("/admin/sms");
    return { success: true as const };
  } catch (error) {
    console.error("Erreur lors de la suppression du contact SMS:", error);
    return { error: "unknown" as const };
  }
}

export async function removeSmsParentStudentAssociation(
  contactId: string,
  studentId: string,
) {
  const auth = await getAdminAuthContext();
  if (!auth.ok) return { error: auth.error };
  if (
    typeof contactId !== "string" ||
    contactId.length > 100 ||
    typeof studentId !== "string" ||
    studentId.length > 100
  ) {
    return { error: "invalid" as const };
  }

  try {
    const result = await prisma.smsParentStudent.deleteMany({
      where: { parentContactId: contactId, studentId },
    });
    await prisma.smsAuditLog.create({
      data: {
        actorId: auth.user.id,
        action: "CONTACT_STUDENT_UNLINKED",
        targetType: "SmsParentContact",
        targetId: contactId,
        metadata: { studentId },
      },
    });
    revalidatePath("/admin/sms");
    return { success: true as const, removed: result.count };
  } catch (error) {
    console.error("Erreur lors de la suppression du lien parent-élève:", error);
    return { error: "unknown" as const };
  }
}

export async function requestSmsContactVerification(contactId: string) {
  const auth = await getAdminAuthContext();
  if (!auth.ok) return { error: auth.error };
  if (typeof contactId !== "string" || contactId.length > 100) {
    return { error: "invalid" as const };
  }

  const contact = await prisma.smsParentContact.findUnique({
    where: { id: contactId },
    select: { id: true, originalPhone: true, consentAt: true },
  });
  if (!contact) return { error: "not_found" as const };
  if (!contact.consentAt) return { error: "consent_required" as const };

  try {
    await sendSmsVerificationCode({
      contactId: contact.id,
      phone: contact.originalPhone,
    });
    await prisma.smsParentContact.update({
      where: { id: contact.id },
      data: { verification: "PENDING" },
    });
    await prisma.smsAuditLog.create({
      data: {
        actorId: auth.user.id,
        action: "CONTACT_VERIFICATION_REQUESTED",
        targetType: "SmsParentContact",
        targetId: contact.id,
      },
    });
    return { success: true as const };
  } catch (error) {
    console.error("Erreur lors de l'envoi du code de vérification:", error);
    return { error: "verification_unavailable" as const };
  }
}

export async function verifySmsContact(contactId: string, code: string) {
  const auth = await getAdminAuthContext();
  if (!auth.ok) return { error: auth.error };
  if (
    typeof contactId !== "string" ||
    contactId.length > 100 ||
    typeof code !== "string" ||
    code.length > 12
  ) {
    return { error: "invalid" as const };
  }

  try {
    const verified = await verifySmsPhoneChallenge({ contactId, code });
    if (!verified) return { error: "verification_failed" as const };
    const contact = await prisma.smsParentContact.findUnique({
      where: { id: contactId },
      select: { consentAt: true },
    });
    await prisma.smsParentContact.update({
      where: { id: contactId },
      data: { smsEnabled: Boolean(contact?.consentAt) },
    });
    await prisma.smsAuditLog.create({
      data: {
        actorId: auth.user.id,
        action: "CONTACT_VERIFIED",
        targetType: "SmsParentContact",
        targetId: contactId,
      },
    });
    revalidatePath("/admin/sms");
    return { success: true as const };
  } catch (error) {
    console.error("Erreur lors de la vérification du contact SMS:", error);
    return { error: "unknown" as const };
  }
}

const importRowSchema = z.object({
  studentName: z.string().trim().max(160),
  className: z.string().trim().max(120),
  parentName: z.string().trim().max(160),
  phone: z.string().trim().max(80),
  relation: z.enum(["FATHER", "MOTHER", "GUARDIAN", "OTHER"]),
});

const importRowsSchema = z.array(importRowSchema).min(1).max(500);

interface PreparedImportRow {
  rowNumber: number;
  studentName: string;
  className: string;
  schoolClassId: string | null;
  parentName: string;
  phone: string;
  normalizedPhone: string | null;
  relation: SmsParentRelation;
  errorReason: string | null;
  warning: string | null;
}

function importKey(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLocaleLowerCase("fr");
}

function getImportRowErrorReason(
  row: z.infer<typeof importRowSchema>,
  phone: ReturnType<typeof normalizeCotedIvoirePhone>,
) {
  if (!row.studentName || !row.className || !row.parentName) {
    return "Nom de l'élève, classe ou responsable manquant";
  }
  if (!phone.valid) return describePhoneError(phone.reason);
  return null;
}

async function prepareSmsImport(input: unknown) {
  const parsed = importRowsSchema.safeParse(input);
  if (!parsed.success) return null;

  const classes = await prisma.schoolClass.findMany({
    select: { id: true, name: true },
  });
  const classMap = new Map(
    classes.map((schoolClass) => [importKey(schoolClass.name), schoolClass]),
  );
  const prepared: PreparedImportRow[] = parsed.data.map((row, index) => {
    const classMatch = classMap.get(importKey(row.className));
    const phone = normalizeCotedIvoirePhone(row.phone);
    const errorReason = getImportRowErrorReason(row, phone);
    return {
      rowNumber: index + 2,
      studentName: row.studentName,
      className: classMatch?.name ?? row.className,
      schoolClassId: classMatch?.id ?? null,
      parentName: row.parentName,
      phone: row.phone,
      normalizedPhone: phone.valid ? phone.normalizedPhone : null,
      relation: row.relation,
      errorReason,
      warning:
        !classMatch && row.className
          ? "Classe absente du référentiel; elle sera conservée comme libellé."
          : null,
    };
  });

  const seenRows = new Set<string>();
  const phoneNames = new Map<string, Set<string>>();
  for (const row of prepared) {
    if (row.errorReason || !row.normalizedPhone) continue;
    const identity = [
      importKey(row.studentName),
      importKey(row.className),
      row.normalizedPhone,
      row.relation,
    ].join("|");
    if (seenRows.has(identity)) {
      row.errorReason = "Ligne dupliquée dans ce fichier";
    } else {
      seenRows.add(identity);
    }
    const names = phoneNames.get(row.normalizedPhone) ?? new Set<string>();
    names.add(`${importKey(row.parentName)}:${row.relation}`);
    phoneNames.set(row.normalizedPhone, names);
  }
  for (const row of prepared) {
    if (
      row.normalizedPhone &&
      (phoneNames.get(row.normalizedPhone)?.size ?? 0) > 1 &&
      !row.errorReason
    ) {
      row.warning =
        "Numéro partagé entre plusieurs responsables; les liens seront conservés.";
    }
  }
  return prepared;
}

export async function previewSmsImport(input: unknown) {
  const auth = await getAdminAuthContext();
  if (!auth.ok) return { error: auth.error };
  try {
    const rows = await prepareSmsImport(input);
    if (!rows) return { error: "invalid" as const };
    return {
      rows: rows.map((row) => ({
        rowNumber: row.rowNumber,
        studentName: row.studentName,
        className: row.className,
        parentName: row.parentName,
        phone: row.phone,
        normalizedPhone: row.normalizedPhone,
        relation: row.relation,
        errorReason: row.errorReason,
        warning: row.warning,
      })),
      acceptedCount: rows.filter((row) => !row.errorReason).length,
      rejectedCount: rows.filter((row) => Boolean(row.errorReason)).length,
    };
  } catch (error) {
    console.error("Erreur lors de l'aperçu de l'import SMS:", error);
    return { error: "unknown" as const };
  }
}

export async function commitSmsImport(input: unknown, idempotencyKey: string) {
  const auth = await getAdminAuthContext();
  if (!auth.ok) return { error: auth.error };
  if (
    typeof idempotencyKey !== "string" ||
    idempotencyKey.length < 16 ||
    idempotencyKey.length > 120
  ) {
    return { error: "invalid" as const };
  }

  try {
    const rows = await prepareSmsImport(input);
    if (!rows) return { error: "invalid" as const };
    const existing = await prisma.smsImportBatch.findUnique({
      where: { idempotencyKey },
      select: {
        id: true,
        importedRows: true,
        rejectedRows: true,
      },
    });
    if (existing) return { success: true as const, batch: existing };

    const batch = await prisma.$transaction(async (transaction) => {
      const validRows = rows.filter(
        (row): row is PreparedImportRow & { normalizedPhone: string } =>
          !row.errorReason && Boolean(row.normalizedPhone),
      );
      const rejectedRows = rows.filter((row) => Boolean(row.errorReason));
      const batchRecord = await transaction.smsImportBatch.create({
        data: {
          idempotencyKey,
          createdById: auth.user.id,
          totalRows: rows.length,
          importedRows: validRows.length,
          rejectedRows: rejectedRows.length,
        },
        select: { id: true, importedRows: true, rejectedRows: true },
      });
      const students = new Map<string, string>();
      const contacts = new Map<string, string>();
      const relationships = new Map<
        string,
        {
          parentContactId: string;
          studentId: string;
          relation: SmsParentRelation;
        }
      >();

      for (const row of validRows) {
        const studentKey = `${importKey(row.studentName)}|${importKey(row.className)}`;
        let studentId = students.get(studentKey);
        if (!studentId) {
          const existingStudent = await transaction.smsStudent.findFirst({
            where: {
              displayName: { equals: row.studentName, mode: "insensitive" },
              className: { equals: row.className, mode: "insensitive" },
            },
            select: { id: true },
          });
          const student =
            existingStudent ??
            (await transaction.smsStudent.create({
              data: {
                displayName: row.studentName,
                className: row.className,
                schoolClassId: row.schoolClassId,
                createdById: auth.user.id,
              },
              select: { id: true },
            }));
          studentId = student.id;
          students.set(studentKey, studentId);
        }

        let contactId = contacts.get(row.normalizedPhone);
        if (!contactId) {
          const existingContact = await transaction.smsParentContact.findFirst({
            where: { normalizedPhone: row.normalizedPhone },
            select: { id: true },
          });
          const contact =
            existingContact ??
            (await transaction.smsParentContact.create({
              data: {
                displayName: row.parentName,
                originalPhone: row.phone,
                normalizedPhone: row.normalizedPhone,
                relation: row.relation,
                createdById: auth.user.id,
              },
              select: { id: true },
            }));
          contactId = contact.id;
          contacts.set(row.normalizedPhone, contactId);
        }

        const relationshipKey = `${contactId}|${studentId}`;
        relationships.set(relationshipKey, {
          parentContactId: contactId,
          studentId,
          relation: row.relation,
        });
      }

      if (relationships.size) {
        await transaction.smsParentStudent.createMany({
          data: [...relationships.values()],
          skipDuplicates: true,
        });
      }
      await transaction.smsImportRow.createMany({
        data: rows.map((row) => ({
          batchId: batchRecord.id,
          rowNumber: row.rowNumber,
          studentName: row.studentName || null,
          className: row.className || null,
          parentName: row.parentName || null,
          originalPhone: row.phone || null,
          relation: row.relation,
          normalizedPhone: row.normalizedPhone,
          errorReason: row.errorReason ?? row.warning,
        })),
      });
      await transaction.smsAuditLog.create({
        data: {
          actorId: auth.user.id,
          action: "CONTACTS_IMPORTED",
          targetType: "SmsImportBatch",
          targetId: batchRecord.id,
          metadata: {
            importedRows: batchRecord.importedRows,
            rejectedRows: batchRecord.rejectedRows,
          },
        },
      });
      return batchRecord;
    });
    revalidatePath("/admin/sms");
    return { success: true as const, batch };
  } catch (error) {
    if (isPrismaUniqueError(error)) {
      const existing = await prisma.smsImportBatch.findUnique({
        where: { idempotencyKey },
        select: { id: true, importedRows: true, rejectedRows: true },
      });
      if (existing) return { success: true as const, batch: existing };
    }
    console.error("Erreur lors de l'import des contacts SMS:", error);
    return { error: "unknown" as const };
  }
}

const userSmsSettingsSchema = z.object({
  telephone: z.string().trim().max(80),
  receiveSms: z.boolean(),
  categories: z.array(z.enum(SMS_NOTIFICATION_CATEGORIES)).max(9),
});

async function getSignedInUserId(): Promise<string | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user?.id ?? null;
}

export async function updateMySmsSettings(input: unknown) {
  const userId = await getSignedInUserId();
  if (!userId) return { error: "auth_required" as const };

  const parsed = userSmsSettingsSchema.safeParse(input);
  if (!parsed.success) return { error: "invalid" as const };
  const data = parsed.data;
  const phone = data.telephone
    ? normalizeCotedIvoirePhone(data.telephone)
    : null;
  if (phone && !phone.valid) return { error: phone.reason };
  if (data.receiveSms && !phone) return { error: "phone_required" as const };

  try {
    let requiresVerification = false;
    await prisma.$transaction(async (transaction) => {
      const current = await transaction.user.findUnique({
        where: { id: userId },
        select: {
          telephone: true,
          telephoneVerifiedAt: true,
          smsConsentAt: true,
        },
      });
      if (!current) throw new Error("Utilisateur introuvable");

      const oldPhone = current.telephone
        ? normalizeCotedIvoirePhone(current.telephone)
        : null;
      const phoneChanged =
        phone?.valid !== oldPhone?.valid ||
        (phone?.valid &&
          oldPhone?.valid &&
          phone.normalizedPhone !== oldPhone.normalizedPhone);
      const verified = Boolean(
        !phoneChanged && current.telephoneVerifiedAt && phone?.valid,
      );
      requiresVerification = Boolean(data.receiveSms && !verified);
      await transaction.user.update({
        where: { id: userId },
        data: {
          telephone: data.telephone || null,
          telephoneVerifiedAt: phoneChanged
            ? null
            : current.telephoneVerifiedAt,
          smsConsentAt: data.receiveSms
            ? (current.smsConsentAt ?? new Date())
            : null,
          smsEnabled: Boolean(data.receiveSms && verified),
        },
      });

      for (const category of SMS_NOTIFICATION_CATEGORIES) {
        const enabled = data.receiveSms && data.categories.includes(category);
        await transaction.smsUserPreference.upsert({
          where: { userId_category: { userId, category } },
          create: { userId, category, enabled },
          update: { enabled },
        });
      }

      await transaction.smsAuditLog.create({
        data: {
          actorId: userId,
          action: "USER_SMS_PREFERENCES_UPDATED",
          targetType: "User",
          targetId: userId,
          metadata: {
            phoneChanged,
            receiveSms: data.receiveSms,
            categoryCount: data.categories.length,
          },
        },
      });
    });
    revalidatePath("/profile");
    revalidatePath("/admin/sms");
    return {
      success: true as const,
      requiresVerification,
    };
  } catch (error) {
    console.error(
      "Erreur lors de l'enregistrement des préférences SMS:",
      error,
    );
    return { error: "unknown" as const };
  }
}

export async function requestMySmsVerification() {
  const userId = await getSignedInUserId();
  if (!userId) return { error: "auth_required" as const };

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      telephone: true,
      telephoneVerifiedAt: true,
      smsConsentAt: true,
    },
  });
  if (!user?.telephone) return { error: "phone_required" as const };
  if (!user.smsConsentAt) return { error: "consent_required" as const };
  if (user.telephoneVerifiedAt) return { error: "already_verified" as const };

  try {
    await sendSmsVerificationCode({ userId, phone: user.telephone });
    return { success: true as const };
  } catch (error) {
    console.error("Erreur lors de l'envoi du code de vérification:", error);
    return { error: "verification_unavailable" as const };
  }
}

export async function verifyMySmsPhone(code: string) {
  const userId = await getSignedInUserId();
  if (!userId) return { error: "auth_required" as const };
  if (typeof code !== "string" || code.length > 12) {
    return { error: "invalid" as const };
  }

  try {
    const verified = await verifySmsPhoneChallenge({ userId, code });
    if (!verified) return { error: "verification_failed" as const };
    await prisma.smsAuditLog.create({
      data: {
        actorId: userId,
        action: "USER_PHONE_VERIFIED",
        targetType: "User",
        targetId: userId,
      },
    });
    revalidatePath("/profile");
    return { success: true as const };
  } catch (error) {
    console.error("Erreur lors de la vérification du numéro:", error);
    return { error: "unknown" as const };
  }
}
