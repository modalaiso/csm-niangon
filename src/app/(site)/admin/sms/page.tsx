import type { SmsNotificationCategory } from "@prisma/client";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { SmsDashboard } from "@/components/admin/sms-dashboard";
import { requireAdmin } from "@/lib/auth/admin-guard";
import { prisma } from "@/lib/prisma";
import { SMS_NOTIFICATION_CATEGORIES } from "@/lib/sms/constants";
import { isOrangeSmsConfigured } from "@/lib/sms/orange";

export const metadata = {
  title: "Communication SMS | Dashboard - CSM Niangon",
};

export default async function AdminSmsPage() {
  await requireAdmin();

  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);

  const [
    campaigns,
    contacts,
    students,
    schoolClasses,
    optedInUsers,
    notificationSettings,
    providerConfig,
    monthlyLogs,
    campaignCount,
    contactCount,
  ] = await Promise.all([
    prisma.smsCampaign.findMany({
      orderBy: { createdAt: "desc" },
      take: 30,
      select: {
        id: true,
        title: true,
        content: true,
        audienceType: true,
        status: true,
        selectedCount: true,
        uniqueCount: true,
        sentCount: true,
        successCount: true,
        failedCount: true,
        uncertainCount: true,
        invalidCount: true,
        createdAt: true,
        startedAt: true,
        completedAt: true,
        createdBy: { select: { prenom: true, nom: true } },
      },
    }),
    prisma.smsParentContact.findMany({
      orderBy: { createdAt: "desc" },
      take: 200,
      select: {
        id: true,
        displayName: true,
        originalPhone: true,
        normalizedPhone: true,
        relation: true,
        smsEnabled: true,
        consentAt: true,
        verification: true,
        verifiedAt: true,
        students: {
          select: {
            studentId: true,
            relation: true,
            smsEnabled: true,
            student: { select: { displayName: true, className: true } },
          },
        },
        preferences: {
          where: { enabled: true },
          select: { category: true },
        },
      },
    }),
    prisma.smsStudent.findMany({
      orderBy: [{ className: "asc" }, { displayName: "asc" }],
      take: 1000,
      select: { id: true, displayName: true, className: true },
    }),
    prisma.schoolClass.findMany({
      orderBy: [{ level: "asc" }, { name: "asc" }],
      select: { id: true, name: true, level: true },
    }),
    prisma.user.findMany({
      where: {
        role: "USER",
        telephone: { not: null },
        telephoneVerifiedAt: { not: null },
        smsEnabled: true,
        smsConsentAt: { not: null },
      },
      orderBy: [{ classe: "asc" }, { nom: "asc" }, { prenom: "asc" }],
      take: 1000,
      select: { id: true, nom: true, prenom: true, classe: true },
    }),
    prisma.smsNotificationSetting.findMany({
      select: { category: true, enabled: true },
    }),
    prisma.smsProviderConfig.findUnique({
      where: { id: "orange-ci" },
      select: {
        creditBalance: true,
        creditUpdatedAt: true,
        creditExpiresAt: true,
        maxRatePerMinute: true,
      },
    }),
    prisma.smsSendLog.groupBy({
      by: ["status"],
      where: { createdAt: { gte: monthStart } },
      _count: { _all: true },
    }),
    prisma.smsCampaign.count(),
    prisma.smsParentContact.count(),
  ]);

  return (
    <div className="mx-auto max-w-7xl">
      <AdminPageHeader
        title="Communication SMS"
        description="Campagnes sécurisées, contacts parents, préférences de réception et suivi des envois Orange."
      />
      <SmsDashboard
        campaigns={campaigns}
        contacts={contacts}
        students={students}
        classes={schoolClasses}
        optedInUsers={optedInUsers}
        settings={
          Object.fromEntries(
            SMS_NOTIFICATION_CATEGORIES.map((category) => [
              category,
              notificationSettings.find(
                (setting) => setting.category === category,
              )?.enabled ?? false,
            ]),
          ) as Record<SmsNotificationCategory, boolean>
        }
        provider={{
          configured: isOrangeSmsConfigured(),
          creditBalance: providerConfig?.creditBalance ?? null,
          creditUpdatedAt: providerConfig?.creditUpdatedAt ?? null,
          creditExpiresAt: providerConfig?.creditExpiresAt ?? null,
          ratePerMinute: providerConfig?.maxRatePerMinute ?? 300,
          senderNameConfigured: Boolean(
            process.env.ORANGE_SMS_SENDER_NAME?.trim(),
          ),
        }}
        monthlyLogs={monthlyLogs.map(({ status, _count }) => ({
          status,
          count: _count._all,
        }))}
        campaignCount={campaignCount}
        contactCount={contactCount}
      />
    </div>
  );
}
