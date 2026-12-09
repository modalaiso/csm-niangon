globalThis.addEventListener("push", (event) => {
  if (!event.data) return;

  const payload = event.data.json();
  event.waitUntil(
    globalThis.registration.showNotification(payload.title || "CSM Niangon", {
      body: payload.body || "",
      icon: "/web-app-manifest-192x192.png",
      badge: "/icon0.svg",
      tag: payload.id,
      data: { url: payload.url || "/notifications" },
    }),
  );
});

globalThis.addEventListener("notificationclick", (event) => {
  event.notification.close();

  const targetUrl = new URL(
    event.notification.data?.url || "/notifications",
    globalThis.location.origin,
  );
  if (targetUrl.origin !== globalThis.location.origin) return;

  event.waitUntil(
    (async () => {
      const clients = await globalThis.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });

      for (const client of clients) {
        if (client.url.startsWith(globalThis.location.origin)) {
          await client.navigate(targetUrl.href);
          return client.focus();
        }
      }

      return globalThis.clients.openWindow(targetUrl.href);
    })(),
  );
});
