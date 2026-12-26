// Produce identical engine modules for local development and the staged Pages site.
import { build } from "esbuild";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { ENGINE_REVISION } from "../src/nexus-host.js";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = (path) => readFile(join(root, path), "utf8");
const service = "src/core-domains/factory/services.js";
const vendor = `vendor/nexusengine/${ENGINE_REVISION}`;
const url = `https://cdn.jsdelivr.net/gh/LuminaryLabs-Dev/NexusEngine@${ENGINE_REVISION}/${service}`;

export async function studioAssets() {
  const deps = JSON.parse(await read("package.json")).devDependencies;
  if (!deps.nexusengine.endsWith("/" + ENGINE_REVISION))
    throw Error("Engine revision mismatch");
  const result = await build({
    absWorkingDir: root,
    entryPoints: {
      "src/nexus-host": "src/nexus-host.js",
      [vendor + "/factory"]: "node_modules/nexusengine/" + service,
    },
    outdir: root,
    bundle: true,
    write: false,
    metafile: true,
    format: "esm",
    platform: "browser",
    target: "es2022",
    minify: true,
    keepNames: true,
  });
  for (const output of Object.values(result.metafile.outputs)) {
    if (output.imports.length)
      throw Error("Unexpected external Engine dependency");
  }
  const assets = new Map(
    result.outputFiles.map((f) => [
      relative(root, f.path).replaceAll("\\", "/"),
      f.contents,
    ]),
  );
  assets.set(
    vendor + "/LICENSE",
    await read("node_modules/nexusengine/LICENSE"),
  );

  const three = "vendor/three-" + deps.three;
  for (const file of [
    "LICENSE",
    "build/three.module.min.js",
    "build/three.core.min.js",
  ]) {
    assets.set(three + "/" + file, await read("node_modules/three/" + file));
  }
  for (const [name, prefix] of [
    ["index.html", "./"],
    ["src/workspace.html", "../"],
  ]) {
    const html = await read(name);
    const tag = /(<script type="importmap">)([\s\S]*?)(<\/script>)/;
    if (!tag.test(html)) throw Error("Missing browser import map in " + name);
    assets.set(
      name,
      html.replace(tag, (_, before, json, after) => {
        const map = JSON.parse(json);
        // Remap only the exact locked URL imported by Kits. Historical pins retain their identity.
        map.imports[url] = prefix + vendor + "/factory.js";
        map.imports.three = prefix + three + "/build/three.module.min.js";
        return before + JSON.stringify(map, null, 2) + after;
      }),
    );
  }
  return assets;
}

export async function stageStudio(directory) {
  for (const [name, data] of await studioAssets()) {
    const target = join(directory, name);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, data);
  }
}
