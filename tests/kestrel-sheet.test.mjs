import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {range,digest,replay,tileSize} from '../src/kestrel-sheet.js'

test('Kestrel entry and 10 x 10 sheet dimensions',()=>{
  const hub=readFileSync(new URL('../index.html',import.meta.url),'utf8')
  assert.match(hub,/href="\.\/src\/kestrel\.html"/)
  assert.equal(tileSize*10,5120)
  const seeds=range(1)
  assert.equal(seeds.length,100)
  assert.equal(seeds[46],47)
  assert.equal(seeds.at(-1),100)
  assert.equal(new Set(seeds.concat(range(101))).size,200)
  assert.deepEqual(range(0xffffffff,1),[0xffffffff])
  for(const seed of [-1,4294967197,Number.NaN,.33]) assert.throws(()=>range(seed))
})

test('sheet replay binds kit, version, parameters and artifact',async()=>{
  const generate=(id,{seed,...params})=>({id,seed,params,version:'1',parts:[{n:seed*params.wear}]})
  const seed=47,params={wear:.33,lod:0}
  const model=generate('fixture',{seed,...params})
  const manifest={schema:'nexusfactory.studio/kestrel-sheet/1',start:seed,kitId:model.id,
    version:model.version,seeds:[{seed,params,sha256:await digest(model)}]}
  assert.deepEqual(await replay(generate,manifest,0),model)
  for(const change of [{kitId:'other'},{schema:'other'},{version:'2'},{start:12}]){
    await assert.rejects(replay(generate,{...manifest,...change},0))
  }
  for(const change of [{params:{wear:.15}},{sha256:'0'.repeat(64)},{seed:12},{params:null}]){
    await assert.rejects(replay(generate,{...manifest,seeds:[{...manifest.seeds[0],...change}]},0))
  }
})
