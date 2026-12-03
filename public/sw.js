const CACHE = "lamsa-shell-v6";

const PRECACHE = [
  "/offline.html",
  "/icons/favicon-64.png",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
  "/icons/apple-touch-icon.png",
  "/pwa/shot-home.png",
  "/pwa/shot-shop.png",
  "/pwa/shot-order.png",
];

function isUserRequest(url, request) {
  if (request.headers.get("x-tsr-serverfn") === "true") return true;
  if (request.headers.get("authorization")) return true;
  const path = url.pathname;
  if (path.startsWith("/api/")) return true;
  if (path.startsWith("/_server")) return true;
  return false;
}

function isStaticAsset(path) {
  return (
    path.startsWith("/icons/") ||
    path.startsWith("/pwa/") ||
    path === "/offline.html" ||
    path === "/icons/favicon-64.png"
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await Promise.all(
        PRECACHE.map(async (url) => {
          try {
            await cache.add(url);
          } catch {
            // A missing shell file must not block the worker from installing.
          }
        }),
      );
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/orders") || url.pathname.startsWith("/order/")) return;
  if (isUserRequest(url, request)) return;

  if (request.mode === "navigate") {
    // Home and login (and every other document) depend on the signed-in user.
    // Never write those responses into the cache.
    event.respondWith(
      fetch(request).catch(async () => {
        const offline = await caches.match("/offline.html");
        if (offline) return offline;
        return new Response("غير متصل", {
          status: 503,
          headers: { "content-type": "text/plain; charset=utf-8" },
        });
      }),
    );
    return;
  }

  if (!isStaticAsset(url.pathname)) return;

  event.respondWith(
    caches.match(request).then((cached) => {
      const fetched = fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
          }
          return response;
        })
        .catch(() => cached);
      return cached || fetched;
    }),
  );
});

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }
  const orderId = typeof data.orderId === "number" ? data.orderId : null;
  const title = typeof data.title === "string" && data.title ? data.title : "لمسة";
  const body = typeof data.body === "string" && data.body ? data.body : "في تحديث جديد على طلبك";
  const url = orderId ? `/orders/${orderId}` : "/";
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      tag: orderId ? `order-${orderId}` : "lamsa",
      data: { url },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(
    (async () => {
      const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of all) {
        try {
          if (new URL(client.url).pathname === url && "focus" in client) return client.focus();
        } catch {
          // Ignore unparseable client URLs.
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(url);
      return undefined;
    })(),
  );
});
