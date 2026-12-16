import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {trial,ids,playerFrame} from '../src/xr/trials.js'

test('XR Lab route, fixture coverage and hand ownership',()=>{
  assert.match(readFileSync('index.html','utf8'),/href=".\/src\/xr\/lab.html"/)
  assert.equal(new Set(ids).size,15)
  for(const id of ids){
    const [target]=playerFrame(1,null,null,id).targets
    assert.equal(target.maxHolders,id==='container'?2:1)
  }
})

// Studio alone can run unit tests. The deployment build checks out all pinned peers.
const locate=name=>['./'+name,'../'+name].find(p=>existsSync(p+'/package.json'))
const engine=locate('NexusEngine'),rig=locate('NexusEngine-Kits'),kits=locate('kestrel-kits')||locate('NexusFactory-Kits')
test('Selected fixture seeds reproduce and pass controller and gravity probes',{skip:!(engine&&rig&&kits)},async()=>{
  const {bundle}=await import('../scripts/xr-build.mjs')
  const result=await bundle({stdin:{contents:[
    "export {generateFixture} from 'kits/kestrel/fixtures.js'",
    "export {createXRRig} from 'rig'",
    "export {solveCoupled} from 'nexusengine/domains/physics/solver'"
  ].join(';'),resolveDir:process.cwd()},write:false})
  const {generateFixture,createXRRig,solveCoupled}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'))
  for(const id of ids){
    const count=process.env.XR_STRESS==='1'?100:2
    for(let i=0;i<count;i++)assert.equal(trial(createXRRig,generateFixture,solveCoupled,id,47+i).id,id)
    console.log(id,count,'XR seed probes passed')
  }
})
