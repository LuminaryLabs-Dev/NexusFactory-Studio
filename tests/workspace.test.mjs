import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
test("Factory Lab is reachable in the current Pages layout with the same engine imports", () => {
  const page = read("index.html"),
    lab = read("src/workspace.html");
  assert.ok(page.includes('href="./src/workspace.html"'));
  const map = (s) =>
    JSON.parse(s.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]);
  assert.deepEqual(map(page), map(lab));
  for (const part of ["workspace.js", "workspace.css"])
    assert.ok(lab.includes(part) && read("src/" + part).length);
});
