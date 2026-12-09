"use client";

import { useEffect, useState } from "react";
import {
  getPushVapidPublicKeyForUser,
  removePushSubscription,
  savePushSubscription,
} from "@/app/actions/notifications";
import { Button } from "@/components/ui/button";

type PushState = "loading" | "ready" | "enabled" | "unsupported" | "denied";

function decodeVapidPublicKey(value: string): ArrayBuffer {
  const padded = value + "=".repeat((4 - (value.length % 4)) % 4);
  const base64 = padded.replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  const buffer = new ArrayBuffer(raw.length);
  const bytes = new Uint8Array(buffer);
  for (let index = 0; index < raw.length; index += 1) {
    bytes[index] = raw.charCodeAt(index);
  }
  return buffer;
}

export function PushNotificationControl() {
  const [state, setState] = useState<PushState>("loading");
  const [isPending, setIsPending] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (
      !("serviceWorker" in navigator) ||
      !("PushManager" in window) ||
      !("Notification" in window)
    ) {
      setState("unsupported");
      return;
    }

    if (Notification.permission === "denied") {
      setState("denied");
      return;
    }

    navigator.serviceWorker
      .getRegistration("/")
      .then(async (registration) => {
        const subscription = await registration?.pushManager.getSubscription();
        setState(subscription ? "enabled" : "ready");
      })
      .catch((error) => {
        console.error("Erreur lors de la lecture de l'abonnement push:", error);
        setState("ready");
      });
  }, []);

  const enablePush = async () => {
    setIsPending(true);
    setMessage("");

    try {
      const permission =
        Notification.permission === "granted"
          ? "granted"
          : await Notification.requestPermission();

      if (permission !== "granted") {
        setState(permission === "denied" ? "denied" : "ready");
        setMessage("L’autorisation de notification n’a pas été accordée.");
        return;
      }

      const publicKey = await getPushVapidPublicKeyForUser();
      if (!publicKey) {
        setMessage(
          "Les notifications push ne sont pas encore configurées sur le serveur.",
        );
        return;
      }

      const registration = await navigator.serviceWorker.register("/sw.js", {
        scope: "/",
        updateViaCache: "none",
      });
      const existingSubscription =
        await registration.pushManager.getSubscription();
      const subscription =
        existingSubscription ??
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: decodeVapidPublicKey(publicKey),
        }));

      const result = await savePushSubscription(subscription.toJSON());
      if ("error" in result) {
        console.error(
          "Erreur lors de l'enregistrement de l'abonnement:",
          result,
        );
        setMessage("Impossible d’activer les notifications sur cet appareil.");
        return;
      }

      setState("enabled");
      setMessage("Les notifications sont activées sur cet appareil.");
    } catch (error) {
      console.error(
        "Erreur lors de l'activation des notifications push:",
        error,
      );
      setMessage("Impossible d’activer les notifications sur cet appareil.");
    } finally {
      setIsPending(false);
    }
  };

  const disablePush = async () => {
    setIsPending(true);
    setMessage("");

    try {
      const registration = await navigator.serviceWorker.getRegistration("/");
      const subscription = await registration?.pushManager.getSubscription();
      if (!subscription) {
        setState("ready");
        return;
      }

      const result = await removePushSubscription(subscription.endpoint);
      if ("error" in result) {
        console.error("Erreur lors de la suppression de l'abonnement:", result);
        setMessage("Impossible de désactiver les notifications.");
        return;
      }

      await subscription.unsubscribe();
      setState("ready");
      setMessage("Les notifications sont désactivées sur cet appareil.");
    } catch (error) {
      console.error(
        "Erreur lors de la désactivation des notifications push:",
        error,
      );
      setMessage("Impossible de désactiver les notifications.");
    } finally {
      setIsPending(false);
    }
  };

  return (
    <section className="mt-6 flex flex-col gap-3 rounded-2xl border border-border bg-background p-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h2 className="text-sm font-semibold text-foreground">
          Notifications sur cet appareil
        </h2>
        <p className="mt-1 max-w-xl text-sm text-muted-foreground">
          Recevez les nouvelles publications et réactions même lorsque le site
          est fermé. Activez cette option sur chaque appareil.
        </p>
        {message && (
          <output className="mt-2 block text-sm text-muted-foreground">
            {message}
          </output>
        )}
        {state === "unsupported" && (
          <p className="mt-2 text-sm text-muted-foreground">
            Les notifications push ne sont pas prises en charge par ce
            navigateur.
          </p>
        )}
        {state === "denied" && (
          <p className="mt-2 text-sm text-muted-foreground">
            Autorisez les notifications dans les paramètres de votre navigateur
            pour les activer.
          </p>
        )}
      </div>
      {state !== "unsupported" && state !== "denied" && (
        <Button
          type="button"
          variant={state === "enabled" ? "outline" : "default"}
          disabled={state === "loading" || isPending}
          onClick={state === "enabled" ? disablePush : enablePush}
          className="shrink-0"
        >
          {isPending
            ? "Mise à jour..."
            : state === "enabled"
              ? "Désactiver"
              : "Activer"}
        </Button>
      )}
    </section>
  );
}
