import { readFile, readdir } from "node:fs/promises";
import { resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../", import.meta.url));
const source = resolve(
  root,
  process.env.FACTORY_SOURCE ?? "node_modules/@luminarylabs/nexusfactory-kits",
);
// Only the browser dependency closure. Never copy test output or the developer checkout.
export async function addLibrary(assets) {
  const meta = JSON.parse(await readFile(join(source, "package.json")));
  const registry = JSON.parse(await readFile(join(source, "registry.json")));
  if (
    meta.version !== "0.4.0" ||
    !registry.recipes?.length ||
    !registry.capabilityGraph?.valid
  )
    throw Error("Missing 0.4.0 producer registry");
  const all = [...registry.kits, ...registry.recipes];
  if (new Set(all.map((x) => x.id)).size !== all.length)
    throw Error("Duplicate identity");
  assets.set("library/registry.json", JSON.stringify(registry));
  const copy = async (path) =>
    assets.set("library/" + path, await readFile(join(source, path)));
  for (const path of [
    "src",
    "remix",
    "ports",
    "tools/mesh-sdf-factory/src",
    "tools/amethyst-profile-factory/src",
    "tools/coral-3d",
  ]) {
    for (const relative of await readdir(join(source, path), {
      recursive: true,
    })) {
      const name = relative.replaceAll("\\", "/");
      if (
        !/(?:\.m?js|\.json|LICENSE(?:\.md)?)$/.test(name) ||
        /(^|\/)(node_modules|tests|reviewed|exports|vendor)\//.test(name)
      )
        continue;
      await copy(path + "/" + name);
    }
  }
  for (const file of ["inventory/NexusFactory-Master.json", "LICENSE"])
    await copy(file);
  for (const m of registry.kits)
    if (!assets.has("library/" + m.source.module.replace(/^\.\//, "")))
      throw Error("Missing browser provider " + m.id);
  for (const name of await readdir(join(root, "environments"), {
    recursive: true,
  })) {
    if (/\.(?:js|html|css|webp)$/.test(name))
      assets.set(
        "environments/" + name.replaceAll("\\", "/"),
        await readFile(join(root, "environments", name)),
      );
  }
}
