import {stage} from './kestrel-stage.js'
import {saveImage,sheet} from './kestrel-sheet.js'

// Pages also stages the old renderer for explicit historical sheet replay.
const revision='4334d1f2e72a21c606773a9819ac9bf925545767'
const historical=new URLSearchParams(location.search).get('kits')===revision
const pin=document.querySelector('meta[name="kits-revision"]')?.content
// The original loopback sheet renderer serves sibling sources without a build.
const sibling=!pin&&['localhost','127.0.0.1','[::1]'].includes(location.hostname)&&location.pathname.includes('/NexusFactory-Studio/')
const kits=sibling?'../../NexusFactory-Kits/src/kestrel/':historical?'../vendor/kits/'+revision+'/kestrel/':'../library/src/kestrel/'
const three=sibling?'../../A-Ghost-Above/node_modules/three/build/three.module.js':'../vendor/three-0.180.0/build/three.module.min.js'
async function start(){
  const [T,{generateKestrel,kitIds,kitNames},{buildModel}]=await Promise.all([
    import(three),import(kits+'index.js'),import(kits+'view.js')
  ])
  if(T.REVISION!=='180') throw Error('Kestrel requires Three.js r180.')
  const source=sibling?'sibling':historical?revision:pin
  if(new URLSearchParams(location.search).get('batch')==='1'){
    const rig=stage(T,buildModel,document.createElement('canvas'))
    let current
    window.kestrel={
      ids:kitIds,
      async generate(opts){
        current=null
        current=await sheet(opts,generateKestrel,rig,()=>{},source)
        return current.manifest
      },
      download:()=>saveImage(current.image,'Contact-Sheet-100')
    }
    return
  }
  const {inspect}=await import('./kestrel-inspect.js')
  await inspect({rig:canvas=>stage(T,buildModel,canvas),generate:generateKestrel,kitIds,kitNames,source})
}

start().catch(error=>{
  window.loadError=error.message
  document.getElementById('status').textContent='Studio unavailable. '+error.message
  console.error(error)
})
