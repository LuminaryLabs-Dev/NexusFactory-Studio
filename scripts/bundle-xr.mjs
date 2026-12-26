import {mkdirSync,copyFileSync,existsSync} from 'node:fs'
import {bundle} from './xr-build.mjs'
const out='dist/src/xr'
mkdirSync(out,{recursive:true})
for(const file of ['lab.html','lab.css'])copyFileSync('src/xr/'+file,out+'/'+file)
copyFileSync('node_modules/three/LICENSE',out+'/THREE-LICENSE.txt')
await bundle({entryPoints:['src/xr/lab.js'],outfile:out+'/lab.js'})

// The Pages workflow invokes this entry point after copying the entire site.
if (existsSync('dist/index.html')) {
  const {stageStudio} = await import('./bundle-studio.mjs')
  await stageStudio('dist')
}
