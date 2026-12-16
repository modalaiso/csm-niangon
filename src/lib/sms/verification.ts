import "server-only";

import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { sendOrangeSms } from "@/lib/sms/orange";
import { normalizeCotedIvoirePhone } from "@/lib/sms/phone";

const CHALLENGE_LIFETIME_MS = 10 * 60 * 1000;
const RESEND_DELAY_MS = 60 * 1000;
const MAX_ATTEMPTS = 5;

function hashCode(challengeId: string, code: string): string {
  const secret = process.env.SMS_VERIFICATION_SECRET;
  if (!secret) throw new Error("SMS_VERIFICATION_SECRET non configuré");
  return createHmac("sha256", secret)
    .update(`${challengeId}:${code}`)
    .digest("hex");
}

async function ensureResendDelay(target: {
  userId?: string;
  contactId?: string;
}) {
  const recent = await prisma.smsPhoneChallenge.findFirst({
    where: {
      ...target,
      createdAt: { gt: new Date(Date.now() - RESEND_DELAY_MS) },
    },
    select: { id: true },
  });
  if (recent) {
    throw new Error(
      "Veuillez attendre une minute avant de demander un nouveau code",
    );
  }
}

async function findActiveChallenge(input: {
  code: string;
  userId?: string;
  contactId?: string;
}) {
  const owner = input.userId
    ? { userId: input.userId }
    : { contactId: input.contactId };
  return prisma.smsPhoneChallenge.findFirst({
    where: {
      ...owner,
      verifiedAt: null,
      expiresAt: { gt: new Date() },
      attempts: { lt: MAX_ATTEMPTS },
    },
    orderBy: { createdAt: "desc" },
  });
}

async function getChallengePhoneOwner(
  userId: string | null,
  contactId: string | null,
) {
  if (userId) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { telephone: true, smsConsentAt: true },
    });
    if (!user) return null;
    return {
      currentPhone: user.telephone,
      hasSmsConsent: user.smsConsentAt !== null,
    };
  }
  if (!contactId) return null;

  const contact = await prisma.smsParentContact.findUnique({
    where: { id: contactId },
    select: { originalPhone: true },
  });
  if (!contact) return null;
  return { currentPhone: contact.originalPhone, hasSmsConsent: false };
}

async function markChallengeVerified(
  challenge: {
    id: string;
    userId: string | null;
    contactId: string | null;
  },
  hasSmsConsent: boolean,
) {
  await prisma.$transaction(async (transaction) => {
    await transaction.smsPhoneChallenge.update({
      where: { id: challenge.id },
      data: { verifiedAt: new Date() },
    });
    if (challenge.userId) {
      await transaction.user.update({
        where: { id: challenge.userId },
        data: {
          telephoneVerifiedAt: new Date(),
          smsEnabled: hasSmsConsent,
        },
      });
      return;
    }
    if (challenge.contactId) {
      await transaction.smsParentContact.update({
        where: { id: challenge.contactId },
        data: {
          verification: "VERIFIED",
          verifiedAt: new Date(),
        },
      });
    }
  });
}

export async function sendSmsVerificationCode(target: {
  userId?: string;
  contactId?: string;
  phone: string;
}): Promise<void> {
  if (Boolean(target.userId) === Boolean(target.contactId)) {
    throw new Error("Cible de vérification invalide");
  }
  const phone = normalizeCotedIvoirePhone(target.phone);
  if (!phone.valid) throw new Error("Numéro de téléphone invalide");
  await ensureResendDelay(target);

  const id = crypto.randomUUID();
  const code = String(randomInt(100_000, 1_000_000));
  const challenge = await prisma.smsPhoneChallenge.create({
    data: {
      id,
      userId: target.userId,
      contactId: target.contactId,
      phoneNormalized: phone.normalizedPhone,
      codeHash: hashCode(id, code),
      expiresAt: new Date(Date.now() + CHALLENGE_LIFETIME_MS),
    },
    select: { id: true },
  });

  try {
    await sendOrangeSms(
      phone,
      `CSM Niangon : votre code de vérification est ${code}. Il expire dans 10 minutes.`,
    );
  } catch (error) {
    if (!(error instanceof Error && "uncertain" in error && error.uncertain)) {
      await prisma.smsPhoneChallenge.delete({ where: { id: challenge.id } });
    }
    throw error;
  }
}

export async function verifySmsPhoneChallenge(input: {
  code: string;
  userId?: string;
  contactId?: string;
}): Promise<boolean> {
  if (Boolean(input.userId) === Boolean(input.contactId)) return false;
  if (!/^\d{6}$/.test(input.code)) return false;

  const challenge = await findActiveChallenge(input);
  if (!challenge) return false;

  const phoneOwner = await getChallengePhoneOwner(
    challenge.userId,
    challenge.contactId,
  );
  const normalizedCurrentPhone = phoneOwner?.currentPhone
    ? normalizeCotedIvoirePhone(phoneOwner.currentPhone)
    : null;
  if (
    !normalizedCurrentPhone?.valid ||
    normalizedCurrentPhone.normalizedPhone !== challenge.phoneNormalized
  ) {
    return false;
  }

  const expected = Buffer.from(challenge.codeHash, "hex");
  const actual = Buffer.from(hashCode(challenge.id, input.code), "hex");
  const matches =
    expected.length === actual.length && timingSafeEqual(expected, actual);

  if (!matches) {
    await prisma.smsPhoneChallenge.update({
      where: { id: challenge.id },
      data: { attempts: { increment: 1 } },
    });
    return false;
  }

  await markChallengeVerified(challenge, phoneOwner?.hasSmsConsent ?? false);
  return true;
}
