import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, rename, writeFile } from "node:fs/promises";
import { relative, resolve, sep } from "node:path";

const dist = resolve("dist");
const worker = await readFile(new URL("./service-worker.js", import.meta.url), "utf8");
const hash = createHash("sha256").update(worker);
const paths = [];
const routes = Object.create(null);
const appRoutes = new Set(["/", "/calendar", "/decisions", "/settings"]);
const render = process.env.EXPO_PUBLIC_FLIGHT_LIFE_HOSTING === "render";

const files = (await readdir(dist, { recursive: true, withFileTypes: true }))
  .filter((entry) => entry.isFile())
  .map(({ parentPath, name }) => relative(dist, resolve(parentPath, name)))
  .sort();

for (const file of files) {
  if (file === "service-worker.js" || file.endsWith(".map") || file.split(sep).some((part) => part.startsWith("."))) continue;
  hash.update(file).update(await readFile(resolve(dist, file)));
  const path = file.split(sep).map(encodeURIComponent).join("/");
  if (path.endsWith(".html")) {
    const route = path === "index.html" ? "/" : "/" + path.replace(/(?:\/index)?\.html$/, "");
    // Directory indexes let Render serve clean URLs without an API rewrite.
    if (render && path !== "index.html" && !path.endsWith("/index.html")) {
      const directory = resolve(dist, file.slice(0, -".html".length));
      await mkdir(directory, { recursive: true });
      await rename(resolve(dist, file), resolve(directory, "index.html"));
    }
    if (!appRoutes.has(route)) continue;
    routes[route] = render && route !== "/" ? route + "/" : route;
    paths.push(routes[route]);
  } else {
    paths.push("/" + path);
  }
}

for (const route of appRoutes) {
  if (!routes[route]) throw new Error(`Missing exported app route: ${route}`);
}
const config = [
  `const CACHE_NAME = "flight-life-shell-${hash.digest("hex").slice(0, 16)}";`,
  `const SHELL_PATHS = new Set(${JSON.stringify(paths)});`,
  `const ROUTES = Object.assign(Object.create(null), ${JSON.stringify(routes)});`,
].join("\n");

await writeFile(resolve(dist, "service-worker.js"), `${config}\n${worker}`);
