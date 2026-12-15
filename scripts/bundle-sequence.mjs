import { build } from "../../A-Ghost-Above/node_modules/esbuild/lib/main.js";
import fs from "node:fs";
const output = await build({
  entryPoints: ["src/sequence.js"],
  bundle: true,
  minify: true,
  write: false,
});
fs.writeFileSync(
  "src/sequence.html",
  fs
    .readFileSync("src/sequence.source.html", "utf8")
    .replace("/*BUNDLE*/", () => output.outputFiles[0].text),
);
