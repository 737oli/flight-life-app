import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { relative, resolve, sep } from "node:path";

const dist = resolve("dist");
const worker = await readFile(new URL("./service-worker.js", import.meta.url), "utf8");
const hash = createHash("sha256").update(worker);
const paths = [];

const files = (await readdir(dist, { recursive: true, withFileTypes: true }))
  .filter((entry) => entry.isFile())
  .map(({ parentPath, name }) => relative(dist, resolve(parentPath, name)))
  .sort();

for (const file of files) {
  if (file === "service-worker.js" || file.endsWith(".map")) continue;
  hash.update(file).update(await readFile(resolve(dist, file)));
  const path = file.split(sep).map(encodeURIComponent).join("/");
  paths.push(path === "index.html" ? "/" : `/${path.replace(/\.html$/, "")}`);
}

const config = [
  `const CACHE_NAME = "flight-life-shell-${hash.digest("hex").slice(0, 16)}";`,
  `const SHELL_PATHS = new Set(${JSON.stringify(paths)});`,
].join("\n");

await writeFile(resolve(dist, "service-worker.js"), `${config}\n${worker}`);
