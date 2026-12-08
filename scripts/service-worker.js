self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) =>
    cache.addAll([...SHELL_PATHS].map((path) => new Request(path, { cache: "reload" })))
  ));
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter((name) => name.startsWith("flight-life-shell-") && name !== CACHE_NAME)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const { origin, pathname } = new URL(request.url);
  if (request.method !== "GET" || origin !== self.location.origin) return;
  let shellPath;
  try {
    shellPath = pathname.split("/").map((segment) =>
      encodeURIComponent(decodeURIComponent(segment))).join("/");
  } catch {
    return;
  }
  if (request.mode === "navigate") {
    const route = shellPath.replace(/(?:\/index\.html|\.html|\/)$/, "") || "/";
    shellPath = ROUTES[route];
  } else if (!SHELL_PATHS.has(shellPath)) return;
  if (!shellPath) return;

  event.respondWith((async () => {
    // Keep the document and its hashed bundles on the same release, even during a deploy.
    return await (await caches.open(CACHE_NAME)).match(shellPath) ?? fetch(request);
  })());
});
