// Bundle exact checked-out sources. No floating browser imports or runtime CDN.
import {build} from 'esbuild'
import {existsSync, readFileSync} from 'node:fs'
import {resolve} from 'node:path'

function repo(name, stage=name) {
  const path=[resolve(stage),resolve('..',name)].find(path=>existsSync(path+'/package.json'))
  if(!path)throw Error('Missing sibling repository '+name)
  return path
}
const engine=repo('NexusEngine')
const exports=JSON.parse(readFileSync(engine+'/package.json')).exports
export const bundle=options=>build({
  ...options,
  bundle:true,format:'esm',minify:true,target:'es2022',
  alias:{kits:repo('NexusFactory-Kits','kestrel-kits')+'/src',rig:repo('NexusEngine-Kits')+'/kits/xr/xr-rig-kit/index.js'},
  plugins:[{name:'engine-exports',setup(api){
    api.onResolve({filter:/^nexusengine(\/|$)/},({path})=>{
      const relative=exports[path.replace(/^nexusengine/,'.')]
      if(!relative)throw Error('Unknown Engine export '+path)
      return {path:resolve(engine,relative)}
    })
  }}]
})
