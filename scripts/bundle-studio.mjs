import { addLibrary } from "./library-build.mjs";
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
  const util = "addons/utils/BufferGeometryUtils.js";
  assets.set(
    three + "/" + util,
    await read("node_modules/three/examples/jsm/utils/BufferGeometryUtils.js"),
  );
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
        map.imports["three/" + util] = prefix + three + "/" + util;
        map.imports.three = prefix + three + "/build/three.module.min.js";
        return before + JSON.stringify(map, null, 2) + after;
      }),
    );
  }
  await addLibrary(assets);
  const pin = process.env.FACTORY_SOURCE
    ? "local"
    : deps["@luminarylabs/nexusfactory-kits"].split("/").at(-1);
  if (!process.env.FACTORY_SOURCE && !/^[a-f0-9]{40}$/.test(pin))
    throw Error("Expected exact Kits commit");
  assets.set(
    "src/kestrel.html",
    (await read("src/kestrel.html")).replace(
      "<head>",
      '<head><meta name="kits-revision" content="' + pin + '">',
    ),
  );
  const localMap = {
    ["three/" + util]: "../" + three + "/" + util,
    "kits/": "../library/src/",
    "engine/core-domains/factory/services.js": "../" + vendor + "/factory.js",
    [url]: "../" + vendor + "/factory.js",
    three: "../" + three + "/build/three.module.min.js",
  };
  const gallery = await read("environments/index.html");
  assets.set(
    "environments/index.html",
    gallery.replace(
      '<script type="module" src="./gallery.js">',
      '<script type="importmap">' +
        JSON.stringify({ imports: localMap }) +
        '</script><script type="module" src="./gallery.js">',
    ),
  );
  for (const name of ["atlas", "production", "solar"]) {
    const page = await read(
      "src/" + name + (name === "atlas" ? ".source" : "") + ".html",
    );
    assets.set(
      "src/" + name + ".html",
      page.replace(
        /<script type="importmap">[\s\S]*?<\/script>/,
        '<script type="importmap">' +
          JSON.stringify({ imports: localMap }) +
          "</script>",
      ),
    );
  }
  assets.set(
    "src/sequence.html",
    (await read("src/sequence.source.html")).replace(
      "<script>/*BUNDLE*/</script>",
      '<script type="importmap">' +
        JSON.stringify({ imports: localMap }) +
        '</script><script type="module" src="./sequence.js"></script>',
    ),
  );
  assets.set(
    "src/sequence.js",
    (await read("src/sequence.js"))
      .replace("../../NexusEngine/src/", "engine/")
      .replace("../../NexusFactory-Kits/src/", "kits/") +
      '\nimport {encounter} from "kits/unified/definitions.js";\ninstall(JSON.stringify(encounter),"The crossing.nexus");\n',
  );
  // Some headless Linux hosts have no font for the system-ui generic.
  for (const file of [
    "src/sequence.html",
    "src/atlas.html",
    "src/solar.html",
    "src/production.html",
    "environments/index.html",
    "src/workspace.css",
  ]) {
    const html = assets.get(file) ?? (await read(file));
    assets.set(
      file,
      html.toString().replace(/system-ui(?=\s*[;}])/g, "system-ui, sans-serif"),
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
