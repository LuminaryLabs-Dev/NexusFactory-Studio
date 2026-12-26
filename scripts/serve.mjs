import { studioAssets } from "./bundle-studio.mjs";
import {createEnvironmentHost} from "./environment-host.mjs";
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const bundled = await studioAssets();
const port = Number(process.env.PORT ?? 4173);
const environments=process.env.KITS ? createEnvironmentHost(process.env.KITS) : null;
const types = { ".webp":"image/webp", ".mjs":"text/javascript", ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml" };

createServer(async (request, response) => {
  try {
    const url = new URL(request.url, `http://${request.headers.host}`);
    if(environments && (url.pathname.startsWith("/kits/") || url.pathname==="/render"))return await environments(request,response,url);
    const relative = normalize(decodeURIComponent(url.pathname)).replace(/^([/\\])+/, "") || "index.html";
    const path = join(root, relative);
    if (!path.startsWith(root)) throw new Error("Path traversal rejected.");
    const key = relative.replaceAll("\\", "/");
    const file = !bundled.has(key) && (await stat(path)).isDirectory() ? join(path, "index.html") : path;
    const body = bundled.get(key) ?? await readFile(file);
    response.writeHead(200, { "Content-Type": types[extname(file)] ?? "application/octet-stream", "Cache-Control": "no-store" });
    response.end(body);
  } catch {
    response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("Not found");
  }
}).listen(port, environments ? "127.0.0.1" : undefined, () => console.log(`NexusFactory Studio: http://localhost:${port}`));
