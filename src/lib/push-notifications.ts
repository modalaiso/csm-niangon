import { sendNotification, setVapidDetails } from "web-push";
import { prisma } from "@/lib/prisma";

interface VapidConfiguration {
  publicKey: string;
  privateKey: string;
  subject: string;
}

interface PushNotificationPayload {
  id: string;
  title: string;
  body: string;
  link: string;
}

function getVapidConfiguration(): VapidConfiguration | null {
  const { NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT } =
    process.env;

  if (!NEXT_PUBLIC_VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY || !VAPID_SUBJECT) {
    return null;
  }

  return {
    publicKey: NEXT_PUBLIC_VAPID_PUBLIC_KEY,
    privateKey: VAPID_PRIVATE_KEY,
    subject: VAPID_SUBJECT,
  };
}

export function getPushVapidPublicKey(): string | null {
  return getVapidConfiguration()?.publicKey ?? null;
}

export async function sendPushNotification(
  notification: PushNotificationPayload,
  recipientId: string | null,
): Promise<void> {
  const vapid = getVapidConfiguration();
  if (!vapid) return;

  try {
    setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);
  } catch (error) {
    console.error("Configuration VAPID invalide:", error);
    return;
  }

  try {
    const subscriptions = await prisma.pushSubscription.findMany({
      where: recipientId ? { userId: recipientId } : undefined,
      select: { id: true, endpoint: true, p256dh: true, auth: true },
    });

    await Promise.all(
      subscriptions.map(async (subscription) => {
        try {
          await sendNotification(
            {
              endpoint: subscription.endpoint,
              keys: {
                p256dh: subscription.p256dh,
                auth: subscription.auth,
              },
            },
            JSON.stringify({
              ...notification,
              url: notification.link,
            }),
            { TTL: 604800 },
          );
        } catch (error) {
          const statusCode =
            typeof error === "object" && error !== null && "statusCode" in error
              ? error.statusCode
              : undefined;

          if (statusCode === 404 || statusCode === 410) {
            await prisma.pushSubscription.deleteMany({
              where: { id: subscription.id, endpoint: subscription.endpoint },
            });
            return;
          }

          console.error(
            "Erreur lors de l'envoi d'une notification push:",
            error,
          );
        }
      }),
    );
  } catch (error) {
    console.error("Erreur lors du chargement des abonnements push:", error);
  }
}
