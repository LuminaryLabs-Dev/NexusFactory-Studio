import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { readFile } from "node:fs/promises";

export function createEnvironmentHost(directory) {
  const root = resolve(directory);
  let busy = false;
  return async (req, res, url) => {
    if (url.pathname.startsWith("/kits/")) {
      const file = url.pathname.slice(6);
      if (
        !/^(src\/[\w/-]+\.m?js|registry\.json|inventory\/NexusFactory-Master\.json)$/.test(
          file,
        )
      )
        throw Error("Unsupported asset");
      const body = await readFile(resolve(root, file));
      res.writeHead(200, {
        "Content-Type": file.endsWith(".json")
          ? "application/json"
          : "text/javascript",
        "Cache-Control": "no-store",
      });
      res.end(body);
      return;
    }
    const reply = (code, msg) => {
      res.writeHead(code, { "Content-Type": "text/plain" });
      res.end(msg);
    };
    if (
      req.method !== "POST" ||
      !/^((localhost|127\.0\.0\.1)(:\d+)?)$/.test(req.headers.host) ||
      req.headers.origin !== "http://" + req.headers.host ||
      req.headers["content-type"] !== "application/json"
    )
      return reply(403, "Local Studio requests only");
    if (busy)
      return reply(409, "Blender is busy. Retry after the current render.");
    busy = true;
    try {
      let text = "";
      for await (const chunk of req) {
        text += chunk;
        if (text.length > 1024) return reply(413, "Request too large");
      }
      const { id, seed, spread, relief, mode } = JSON.parse(text);
      if (!["preview", "blend", "final"].includes(mode))
        return reply(400, "Unknown mode");
      const { render } = await import(
        pathToFileURL(resolve(root, "environments/render.mjs")).href
      );
      const bytes = await render({ id, seed, spread, relief }, mode);
      res.writeHead(200, {
        "Content-Type":
          mode === "blend" ? "application/octet-stream" : "image/png",
        "Cache-Control": "no-store",
      });
      res.end(bytes);
    } catch (e) {
      reply(
        e instanceof RangeError ||
          e instanceof SyntaxError ||
          e.message.startsWith("Unknown scene")
          ? 400
          : 500,
        "Render failed. Check the environment, parameters and Blender installation.",
      );
      console.error(e.message);
    } finally {
      busy = false;
    }
  };
}
