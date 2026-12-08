import { readFileSync } from "node:fs";
import { join } from "node:path";
import { runInNewContext } from "node:vm";

const origin = "https://flight-life.example";
const worker = readFileSync(join(__dirname, "../service-worker.js"), "utf8");

function loadWorker() {
  type FetchHandler = (event: { request: { url: string; method: string; mode: string };
    respondWith: (response: Promise<string>) => void }) => void;
  const handlers: Record<string, FetchHandler> = {};
  const fetch = jest.fn().mockResolvedValue("network release");
  const match = jest.fn().mockImplementation(async (path: string) => `installed copy: ${path}`);
  runInNewContext(worker, {
    URL,
    fetch,
    self: { location: { origin }, addEventListener: (name: string, handler: FetchHandler) => {
      handlers[name] = handler;
    } },
    caches: { open: async () => ({ match }) },
    CACHE_NAME: "flight-life-shell-test",
    SHELL_PATHS: new Set(["/", "/calendar/", "/_expo/entry-test.js"]),
    ROUTES: Object.assign(Object.create(null), { "/": "/", "/calendar": "/calendar/" }),
  });
  return { fetch, request(path: string, mode = "navigate") {
    let result: Promise<string> | undefined;
    handlers.fetch({ request: {url: new URL(path, origin).href, method: "GET", mode},
      respondWith: value => { result = value; } });
    return result;
  } };
}

it("keeps deep links and their hashed assets on the installed release", async () => {
  const shell = loadWorker();
  await expect(shell.request("/calendar?from=home")).resolves.toBe("installed copy: /calendar/");
  await expect(shell.request("/calendar/index.html")).resolves.toBe("installed copy: /calendar/");
  await expect(shell.request("/_expo/entry-test.js", "cors")).resolves.toBe("installed copy: /_expo/entry-test.js");
  expect(shell.fetch).not.toHaveBeenCalled();
});

it("does not intercept private APIs, arbitrary files or cross-origin requests", () => {
  const shell = loadWorker();
  expect(shell.request("/api/schedule", "cors")).toBeUndefined();
  expect(shell.request("/api/auth/session")).toBeUndefined();
  expect(shell.request("/toString")).toBeUndefined();
  expect(shell.request("https://elsewhere.example/calendar/")).toBeUndefined();
});
