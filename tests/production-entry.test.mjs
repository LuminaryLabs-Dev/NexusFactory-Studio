import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8')
for(const name of ['production','solar'])test(name+' is reachable with versioned imports',()=>{
 assert(read('index.html').includes('href="./src/'+name+'.html"'))
 const page=read('src/'+name+'.html')
 const map=JSON.parse(page.match(/<script type="importmap">([\s\S]+?)<\/script>/)[1])
 for(const prefix of ['engine/','kits/'])assert.match(map.imports[prefix],/@[a-f0-9]{40}\/src\/$/)
 assert(read('src/'+name+'.js').includes('createFactoryService'))
})
