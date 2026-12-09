"use server";

import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getPushVapidPublicKey } from "@/lib/push-notifications";
import { createClient } from "@/lib/supabase/server";

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string;
  link: string;
  createdAt: Date;
  isRead: boolean;
  actor: {
    username: string;
    prenom: string;
    nom: string;
    avatar: string | null;
  } | null;
}

async function getCurrentUserId(): Promise<string | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user?.id ?? null;
}

const pushSubscriptionSchema = z.object({
  endpoint: z.string().url().max(4096),
  keys: z.object({
    p256dh: z.string().min(1).max(256),
    auth: z.string().min(1).max(256),
  }),
});

const PUSH_SERVICE_HOSTS = [
  "fcm.googleapis.com",
  "push.services.mozilla.com",
  "notify.windows.com",
  "push.apple.com",
];

function isAllowedPushEndpoint(endpoint: string): boolean {
  try {
    const url = new URL(endpoint);
    return (
      url.protocol === "https:" &&
      url.port === "" &&
      PUSH_SERVICE_HOSTS.some(
        (host) => url.hostname === host || url.hostname.endsWith(`.${host}`),
      )
    );
  } catch {
    return false;
  }
}

type PushSubscriptionResult =
  | { success: true }
  | {
      error: "auth_required" | "unavailable" | "invalid" | "unknown";
    };

export async function getPushVapidPublicKeyForUser(): Promise<string | null> {
  const userId = await getCurrentUserId();
  if (!userId) return null;
  return getPushVapidPublicKey();
}

export async function savePushSubscription(
  input: unknown,
): Promise<PushSubscriptionResult> {
  const userId = await getCurrentUserId();
  if (!userId) return { error: "auth_required" };

  const parsed = pushSubscriptionSchema.safeParse(input);
  if (!parsed.success || !isAllowedPushEndpoint(parsed.data.endpoint)) {
    return { error: "invalid" };
  }
  if (!getPushVapidPublicKey()) return { error: "unavailable" };

  try {
    await prisma.pushSubscription.upsert({
      where: { endpoint: parsed.data.endpoint },
      create: {
        userId,
        endpoint: parsed.data.endpoint,
        p256dh: parsed.data.keys.p256dh,
        auth: parsed.data.keys.auth,
      },
      update: {
        userId,
        p256dh: parsed.data.keys.p256dh,
        auth: parsed.data.keys.auth,
      },
    });
    return { success: true };
  } catch (error) {
    console.error(
      "Erreur lors de l'enregistrement de l'abonnement push:",
      error,
    );
    return { error: "unknown" };
  }
}

export async function removePushSubscription(
  endpoint: string,
): Promise<PushSubscriptionResult> {
  const userId = await getCurrentUserId();
  if (!userId) return { error: "auth_required" };

  if (
    endpoint.length > 4096 ||
    !pushSubscriptionSchema.shape.endpoint.safeParse(endpoint).success ||
    !isAllowedPushEndpoint(endpoint)
  ) {
    return { error: "invalid" };
  }

  try {
    await prisma.pushSubscription.deleteMany({
      where: { endpoint, userId },
    });
    return { success: true };
  } catch (error) {
    console.error("Erreur lors de la suppression de l'abonnement push:", error);
    return { error: "unknown" };
  }
}

type GetNotificationsResult =
  | { userId: string; notifications: NotificationItem[] }
  | { error: "auth_required" };

/** Notifications de l'utilisateur courant : personnelles + diffusées à tous */
export async function getMyNotifications(
  limit: number = 30,
): Promise<GetNotificationsResult> {
  const userId = await getCurrentUserId();
  if (!userId) return { error: "auth_required" };

  try {
    const notifications = await prisma.notification.findMany({
      where: { OR: [{ recipientId: userId }, { recipientId: null }] },
      orderBy: { createdAt: "desc" },
      take: limit,
      include: {
        actor: {
          select: { username: true, prenom: true, nom: true, avatar: true },
        },
        reads: { where: { userId }, select: { id: true } },
      },
    });

    return {
      userId,
      notifications: notifications.map((n) => ({
        id: n.id,
        type: n.type,
        title: n.title,
        body: n.body,
        link: n.link,
        createdAt: n.createdAt,
        isRead: n.reads.length > 0,
        actor: n.actor,
      })),
    };
  } catch (error) {
    console.error("Erreur lors du chargement des notifications:", error);
    return { userId, notifications: [] };
  }
}

/** Nombre de notifications non lues (perso + diffusées), pour le badge de la cloche */
export async function getUnreadNotificationCount(): Promise<number> {
  const userId = await getCurrentUserId();
  if (!userId) return 0;

  try {
    // Query directly for unread notifications instead of calculating total - read
    // This avoids issues with deleted notifications or orphaned read records
    const unreadCount = await prisma.notification.count({
      where: {
        OR: [{ recipientId: userId }, { recipientId: null }],
        reads: {
          none: {
            userId,
          },
        },
      },
    });

    return Math.max(0, unreadCount);
  } catch (error) {
    console.error("Erreur lors du calcul des notifications non lues:", error);
    return 0;
  }
}

type SimpleResult = { success: true } | { error: "auth_required" | "unknown" };

export async function markNotificationRead(
  notificationId: string,
): Promise<SimpleResult> {
  const userId = await getCurrentUserId();
  if (!userId) return { error: "auth_required" };

  try {
    await prisma.notificationRead.upsert({
      where: { notificationId_userId: { notificationId, userId } },
      create: { notificationId, userId },
      update: {},
    });
    return { success: true };
  } catch (error) {
    console.error("Erreur lors du marquage de la notification:", error);
    return { error: "unknown" };
  }
}

export async function markAllNotificationsRead(): Promise<SimpleResult> {
  const userId = await getCurrentUserId();
  if (!userId) return { error: "auth_required" };

  try {
    const unread = await prisma.notification.findMany({
      where: {
        OR: [{ recipientId: userId }, { recipientId: null }],
        reads: { none: { userId } },
      },
      select: { id: true },
    });

    if (unread.length > 0) {
      await prisma.notificationRead.createMany({
        data: unread.map((n) => ({ notificationId: n.id, userId })),
        skipDuplicates: true,
      });
    }

    return { success: true };
  } catch (error) {
    console.error("Erreur lors du marquage global des notifications:", error);
    return { error: "unknown" };
  }
}
