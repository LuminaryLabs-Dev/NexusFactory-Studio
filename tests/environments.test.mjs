import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { createEnvironmentHost } from "../scripts/environment-host.mjs";

test("gallery is reachable and has ten full-size WebP references", async () => {
  for (const path of ["index.html", "src/workspace.html"])
    assert.match(await readFile(path, "utf8"), /href="\.\.?\/environments\/"/);
  const images = await readdir("environments/images");
  assert.equal(images.length, 10);
  const js = await readFile("environments/gallery.js", "utf8");
  for (const name of images) {
    const data = await readFile("environments/images/" + name);
    assert.equal(data.toString("ascii", 8, 12), "WEBP");
    assert.ok(js.includes('"' + name.slice(0, -5) + '"'));
  }
});
test("Blender endpoint is local, same-origin, bounded and mode restricted", async () => {
  const host = createEnvironmentHost(".");
  async function status(origin, body, method = "POST") {
    const req = Object.assign([body], {
      method,
      headers: {
        origin,
        host: "localhost:4173",
        "content-type": "application/json",
      },
    });
    let code;
    await host(
      req,
      {
        writeHead(c) {
          code = c;
        },
        end() {},
      },
      new URL("http://localhost:4173/render"),
    );
    return code;
  }
  const local = "http://localhost:4173";
  assert.equal(await status("https://example.org", "{}"), 403);
  assert.equal(await status(local, "{}", "GET"), 403);
  assert.equal(await status(local, "x".repeat(1025)), 413);
  assert.equal(await status(local, '{"mode":"script"}'), 400);
});
