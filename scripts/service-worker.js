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
    shellPath = pathname.replace(/(?:\.html|\/)$/, "")
      .split("/").map((segment) => encodeURIComponent(decodeURIComponent(segment))).join("/") || "/";
  } catch {
    return;
  }
  // Only serve assets and routes from the exported shell. API calls bypass the worker.
  if (!SHELL_PATHS.has(shellPath)) shellPath += "/";
  if (!SHELL_PATHS.has(shellPath)) return;

  event.respondWith((async () => {
    const cached = async () => (await caches.open(CACHE_NAME)).match(shellPath);
    if (request.mode === "navigate") {
      try {
        return await fetch(request);
      } catch {
        return await cached() ?? Response.error();
      }
    }

    return await cached() ?? fetch(request);
  })());
});
