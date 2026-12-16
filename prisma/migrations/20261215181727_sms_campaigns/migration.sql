-- CreateEnum
CREATE TYPE "SmsAudienceType" AS ENUM ('ALL_PARENTS', 'ALL_STUDENTS', 'CLASS', 'GROUP', 'STUDENT_PARENTS', 'TARGETED_USERS', 'MANUAL');

-- CreateEnum
CREATE TYPE "SmsNotificationCategory" AS ENUM ('NEWS', 'ANNOUNCEMENT', 'IMPORTANT_INFO', 'OFFICIAL_COMMUNIQUE', 'SCHEDULE_CHANGE', 'SCHOOL_CALENDAR', 'URGENT', 'RESULTS', 'ACCOUNT_SECURITY');

-- CreateEnum
CREATE TYPE "SmsCampaignStatus" AS ENUM ('DRAFT', 'WAITING', 'RUNNING', 'COMPLETED', 'PARTIAL', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "SmsRecipientStatus" AS ENUM ('QUEUED', 'SENDING', 'SENT', 'FAILED', 'UNCERTAIN', 'CANCELLED', 'INVALID');

-- CreateEnum
CREATE TYPE "SmsParentRelation" AS ENUM ('FATHER', 'MOTHER', 'GUARDIAN', 'OTHER');

-- CreateEnum
CREATE TYPE "SmsVerificationStatus" AS ENUM ('UNVERIFIED', 'PENDING', 'VERIFIED', 'REJECTED');

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "smsConsentAt" TIMESTAMP(3),
ADD COLUMN     "smsEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "telephoneVerifiedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "SmsParentContact" (
    "id" TEXT NOT NULL,
    "displayName" TEXT,
    "originalPhone" TEXT NOT NULL,
    "normalizedPhone" TEXT NOT NULL,
    "relation" "SmsParentRelation" NOT NULL,
    "smsEnabled" BOOLEAN NOT NULL DEFAULT false,
    "consentAt" TIMESTAMP(3),
    "verification" "SmsVerificationStatus" NOT NULL,
    "verifiedAt" TIMESTAMP(3),
    "userId" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SmsParentContact_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SmsStudent" (
    "id" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "className" TEXT NOT NULL,
    "schoolClassId" TEXT,
    "accountUserId" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SmsStudent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SmsParentStudent" (
    "parentContactId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "relation" "SmsParentRelation" NOT NULL,
    "smsEnabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SmsParentStudent_pkey" PRIMARY KEY ("parentContactId","studentId")
);

-- CreateTable
CREATE TABLE "SmsCampaign" (
    "id" TEXT NOT NULL,
    "postId" TEXT,
    "title" TEXT NOT NULL,
    "establishmentId" TEXT,
    "content" TEXT NOT NULL,
    "audienceType" "SmsAudienceType" NOT NULL,
    "automatedCategory" "SmsNotificationCategory",
    "audienceIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "status" "SmsCampaignStatus" NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "selectedCount" INTEGER NOT NULL DEFAULT 0,
    "uniqueCount" INTEGER NOT NULL DEFAULT 0,
    "sentCount" INTEGER NOT NULL DEFAULT 0,
    "successCount" INTEGER NOT NULL DEFAULT 0,
    "failedCount" INTEGER NOT NULL DEFAULT 0,
    "uncertainCount" INTEGER NOT NULL DEFAULT 0,
    "invalidCount" INTEGER NOT NULL DEFAULT 0,
    "scheduledAt" TIMESTAMP(3),
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SmsCampaign_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SmsCampaignRecipient" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "parentContactId" TEXT,
    "userId" TEXT,
    "phoneOriginal" TEXT NOT NULL,
    "normalizedPhone" TEXT,
    "status" "SmsRecipientStatus" NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" TIMESTAMP(3),
    "providerMessageId" TEXT,
    "errorCode" TEXT,
    "errorMessage" TEXT,
    "sentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SmsCampaignRecipient_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SmsSendLog" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "recipientId" TEXT,
    "normalizedPhone" TEXT NOT NULL,
    "status" "SmsRecipientStatus" NOT NULL,
    "providerStatus" TEXT,
    "httpStatus" INTEGER,
    "providerMessageId" TEXT,
    "errorCode" TEXT,
    "errorMessage" TEXT,
    "attempt" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SmsSendLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SmsProviderConfig" (
    "id" TEXT NOT NULL DEFAULT 'orange-ci',
    "provider" TEXT NOT NULL DEFAULT 'ORANGE',
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "senderAddress" TEXT,
    "maxRatePerMinute" INTEGER NOT NULL DEFAULT 300,
    "creditBalance" INTEGER,
    "creditUpdatedAt" TIMESTAMP(3),
    "creditExpiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SmsProviderConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SmsNotificationSetting" (
    "category" "SmsNotificationCategory" NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SmsNotificationSetting_pkey" PRIMARY KEY ("category")
);

-- CreateTable
CREATE TABLE "SmsContactPreference" (
    "contactId" TEXT NOT NULL,
    "category" "SmsNotificationCategory" NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SmsContactPreference_pkey" PRIMARY KEY ("contactId","category")
);

-- CreateTable
CREATE TABLE "SmsUserPreference" (
    "userId" TEXT NOT NULL,
    "category" "SmsNotificationCategory" NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SmsUserPreference_pkey" PRIMARY KEY ("userId","category")
);

-- CreateTable
CREATE TABLE "SmsPhoneChallenge" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "contactId" TEXT,
    "phoneNormalized" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "verifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SmsPhoneChallenge_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SmsImportBatch" (
    "id" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "createdById" TEXT,
    "totalRows" INTEGER NOT NULL DEFAULT 0,
    "importedRows" INTEGER NOT NULL DEFAULT 0,
    "rejectedRows" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SmsImportBatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SmsImportRow" (
    "id" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "rowNumber" INTEGER NOT NULL,
    "studentName" TEXT,
    "className" TEXT,
    "parentName" TEXT,
    "originalPhone" TEXT,
    "relation" TEXT,
    "normalizedPhone" TEXT,
    "errorReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SmsImportRow_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SmsWorkerLease" (
    "id" TEXT NOT NULL DEFAULT 'orange-ci',
    "leaseId" TEXT,
    "lockedUntil" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SmsWorkerLease_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SmsAuditLog" (
    "id" TEXT NOT NULL,
    "actorId" TEXT,
    "action" TEXT NOT NULL,
    "targetType" TEXT NOT NULL,
    "targetId" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SmsAuditLog_pkey" PRIMARY KEY ("id")
);

DO $$
DECLARE
    default_spec record;
BEGIN
    FOR default_spec IN
        SELECT * FROM (VALUES
            ('SmsParentContact', 'relation', enum_last(NULL::"SmsParentRelation")::text),
            ('SmsParentStudent', 'relation', enum_last(NULL::"SmsParentRelation")::text),
            ('SmsParentContact', 'verification', enum_first(NULL::"SmsVerificationStatus")::text),
            ('SmsCampaign', 'status', enum_first(NULL::"SmsCampaignStatus")::text),
            ('SmsCampaignRecipient', 'status', enum_first(NULL::"SmsRecipientStatus")::text)
        ) AS defaults(table_name, column_name, default_value)
    LOOP
        EXECUTE format(
            'ALTER TABLE %I ALTER COLUMN %I SET DEFAULT %L',
            default_spec.table_name,
            default_spec.column_name,
            default_spec.default_value
        );
    END LOOP;
END $$;

-- CreateIndex
CREATE INDEX "SmsParentContact_userId_idx" ON "SmsParentContact"("userId");

-- CreateIndex
CREATE INDEX "SmsParentContact_normalizedPhone_idx" ON "SmsParentContact"("normalizedPhone");

-- CreateIndex
CREATE INDEX "SmsParentContact_smsEnabled_idx" ON "SmsParentContact"("smsEnabled");

-- CreateIndex
CREATE INDEX "SmsParentContact_verification_idx" ON "SmsParentContact"("verification");

-- CreateIndex
CREATE UNIQUE INDEX "SmsStudent_accountUserId_key" ON "SmsStudent"("accountUserId");

-- CreateIndex
CREATE INDEX "SmsStudent_className_idx" ON "SmsStudent"("className");

-- CreateIndex
CREATE INDEX "SmsStudent_schoolClassId_idx" ON "SmsStudent"("schoolClassId");

-- CreateIndex
CREATE INDEX "SmsStudent_displayName_idx" ON "SmsStudent"("displayName");

-- CreateIndex
CREATE INDEX "SmsParentStudent_studentId_idx" ON "SmsParentStudent"("studentId");

-- CreateIndex
CREATE UNIQUE INDEX "SmsCampaign_idempotencyKey_key" ON "SmsCampaign"("idempotencyKey");

-- CreateIndex
CREATE INDEX "SmsCampaign_postId_idx" ON "SmsCampaign"("postId");

-- CreateIndex
CREATE INDEX "SmsCampaign_status_idx" ON "SmsCampaign"("status");

-- CreateIndex
CREATE INDEX "SmsCampaign_createdById_idx" ON "SmsCampaign"("createdById");

-- CreateIndex
CREATE INDEX "SmsCampaign_createdAt_idx" ON "SmsCampaign"("createdAt");

-- CreateIndex
CREATE INDEX "SmsCampaignRecipient_campaignId_status_idx" ON "SmsCampaignRecipient"("campaignId", "status");

-- CreateIndex
CREATE INDEX "SmsCampaignRecipient_status_nextAttemptAt_idx" ON "SmsCampaignRecipient"("status", "nextAttemptAt");

-- CreateIndex
CREATE INDEX "SmsCampaignRecipient_userId_idx" ON "SmsCampaignRecipient"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "SmsCampaignRecipient_campaignId_normalizedPhone_key" ON "SmsCampaignRecipient"("campaignId", "normalizedPhone");

-- CreateIndex
CREATE INDEX "SmsSendLog_campaignId_idx" ON "SmsSendLog"("campaignId");

-- CreateIndex
CREATE INDEX "SmsSendLog_recipientId_idx" ON "SmsSendLog"("recipientId");

-- CreateIndex
CREATE INDEX "SmsSendLog_normalizedPhone_idx" ON "SmsSendLog"("normalizedPhone");

-- CreateIndex
CREATE INDEX "SmsSendLog_createdAt_idx" ON "SmsSendLog"("createdAt");

-- CreateIndex
CREATE INDEX "SmsProviderConfig_enabled_idx" ON "SmsProviderConfig"("enabled");

-- CreateIndex
CREATE INDEX "SmsContactPreference_category_enabled_idx" ON "SmsContactPreference"("category", "enabled");

-- CreateIndex
CREATE INDEX "SmsUserPreference_category_enabled_idx" ON "SmsUserPreference"("category", "enabled");

-- CreateIndex
CREATE INDEX "SmsPhoneChallenge_userId_expiresAt_idx" ON "SmsPhoneChallenge"("userId", "expiresAt");

-- CreateIndex
CREATE INDEX "SmsPhoneChallenge_contactId_expiresAt_idx" ON "SmsPhoneChallenge"("contactId", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "SmsImportBatch_idempotencyKey_key" ON "SmsImportBatch"("idempotencyKey");

-- CreateIndex
CREATE INDEX "SmsImportBatch_createdAt_idx" ON "SmsImportBatch"("createdAt");

-- CreateIndex
CREATE INDEX "SmsImportBatch_createdById_idx" ON "SmsImportBatch"("createdById");

-- CreateIndex
CREATE INDEX "SmsImportRow_batchId_rowNumber_idx" ON "SmsImportRow"("batchId", "rowNumber");

-- CreateIndex
CREATE INDEX "SmsImportRow_normalizedPhone_idx" ON "SmsImportRow"("normalizedPhone");

-- CreateIndex
CREATE INDEX "SmsAuditLog_actorId_idx" ON "SmsAuditLog"("actorId");

-- CreateIndex
CREATE INDEX "SmsAuditLog_targetType_targetId_idx" ON "SmsAuditLog"("targetType", "targetId");

-- CreateIndex
CREATE INDEX "SmsAuditLog_createdAt_idx" ON "SmsAuditLog"("createdAt");

-- AddForeignKey
ALTER TABLE "SmsParentContact" ADD CONSTRAINT "SmsParentContact_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SmsParentContact" ADD CONSTRAINT "SmsParentContact_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SmsStudent" ADD CONSTRAINT "SmsStudent_schoolClassId_fkey" FOREIGN KEY ("schoolClassId") REFERENCES "SchoolClass"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SmsStudent" ADD CONSTRAINT "SmsStudent_accountUserId_fkey" FOREIGN KEY ("accountUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SmsParentStudent" ADD CONSTRAINT "SmsParentStudent_parentContactId_fkey" FOREIGN KEY ("parentContactId") REFERENCES "SmsParentContact"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SmsParentStudent" ADD CONSTRAINT "SmsParentStudent_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "SmsStudent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SmsCampaign" ADD CONSTRAINT "SmsCampaign_postId_fkey" FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SmsCampaign" ADD CONSTRAINT "SmsCampaign_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SmsCampaignRecipient" ADD CONSTRAINT "SmsCampaignRecipient_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "SmsCampaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SmsCampaignRecipient" ADD CONSTRAINT "SmsCampaignRecipient_parentContactId_fkey" FOREIGN KEY ("parentContactId") REFERENCES "SmsParentContact"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SmsCampaignRecipient" ADD CONSTRAINT "SmsCampaignRecipient_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SmsSendLog" ADD CONSTRAINT "SmsSendLog_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "SmsCampaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SmsSendLog" ADD CONSTRAINT "SmsSendLog_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "SmsCampaignRecipient"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SmsContactPreference" ADD CONSTRAINT "SmsContactPreference_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "SmsParentContact"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SmsUserPreference" ADD CONSTRAINT "SmsUserPreference_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SmsPhoneChallenge" ADD CONSTRAINT "SmsPhoneChallenge_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SmsPhoneChallenge" ADD CONSTRAINT "SmsPhoneChallenge_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "SmsParentContact"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SmsImportRow" ADD CONSTRAINT "SmsImportRow_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "SmsImportBatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SmsAuditLog" ADD CONSTRAINT "SmsAuditLog_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE public."SmsParentContact" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."SmsStudent" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."SmsParentStudent" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."SmsCampaign" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."SmsCampaignRecipient" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."SmsSendLog" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."SmsProviderConfig" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."SmsNotificationSetting" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."SmsContactPreference" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."SmsUserPreference" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."SmsPhoneChallenge" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."SmsImportBatch" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."SmsImportRow" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."SmsWorkerLease" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."SmsAuditLog" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE
  public."SmsParentContact",
  public."SmsStudent",
  public."SmsParentStudent",
  public."SmsCampaign",
  public."SmsCampaignRecipient",
  public."SmsSendLog",
  public."SmsProviderConfig",
  public."SmsNotificationSetting",
  public."SmsContactPreference",
  public."SmsUserPreference",
  public."SmsPhoneChallenge",
  public."SmsImportBatch",
  public."SmsImportRow",
  public."SmsWorkerLease",
  public."SmsAuditLog"
FROM anon, authenticated;

