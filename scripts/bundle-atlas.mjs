// Run with the game toolchain, next to the matching Engine and Kits revisions.
import {build} from "../../A-Ghost-Above/node_modules/esbuild/lib/main.js";
import fs from "node:fs";
const result=await build({entryPoints:["src/atlas.js"],bundle:true,minify:true,write:false,alias:{three:"../A-Ghost-Above/node_modules/three/build/three.module.js",kits:"../NexusFactory-Kits/src",engine:"../NexusEngine/src"}});
const source=fs.readFileSync("src/atlas.source.html","utf8").replace(/<script type="importmap">[\s\S]*?<\/script>/,"");
fs.writeFileSync("src/atlas.html",source.replace('<script type="module" src="atlas.js"></script>',()=>'<script>'+result.outputFiles[0].text+'</script>'));
