import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, rename, writeFile } from "node:fs/promises";
import { relative, resolve, sep } from "node:path";

const dist = resolve("dist");
const worker = await readFile(new URL("./service-worker.js", import.meta.url), "utf8");
const hash = createHash("sha256").update(worker);
const paths = [];
const render = process.env.EXPO_PUBLIC_FLIGHT_LIFE_HOSTING === "render";

const files = (await readdir(dist, { recursive: true, withFileTypes: true }))
  .filter((entry) => entry.isFile())
  .map(({ parentPath, name }) => relative(dist, resolve(parentPath, name)))
  .sort();

for (const file of files) {
  if (file === "service-worker.js" || file.endsWith(".map") || file.split(sep).some((part) => part.startsWith("."))) continue;
  hash.update(file).update(await readFile(resolve(dist, file)));
  const path = file.split(sep).map(encodeURIComponent).join("/");
  // Directory indexes make Expo's clean links work on a plain static host without an API rewrite.
  if (render && path.endsWith(".html")) {
    if (path === "index.html" || path.endsWith("/index.html")) {
      paths.push("/" + path.slice(0, -"index.html".length));
    } else {
      const directory = resolve(dist, file.slice(0, -".html".length));
      await mkdir(directory, { recursive: true });
      await rename(resolve(dist, file), resolve(directory, "index.html"));
      paths.push("/" + path.slice(0, -".html".length) + "/");
    }
  } else {
    paths.push(path === "index.html" ? "/" : `/${path.replace(/\.html$/, "")}`);
  }
}

const config = [
  `const CACHE_NAME = "flight-life-shell-${hash.digest("hex").slice(0, 16)}";`,
  `const SHELL_PATHS = new Set(${JSON.stringify(paths)});`,
].join("\n");

await writeFile(resolve(dist, "service-worker.js"), `${config}\n${worker}`);
