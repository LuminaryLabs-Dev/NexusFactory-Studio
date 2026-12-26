// Bundle exact checked-out sources. No floating browser imports or runtime CDN.
import {build} from 'esbuild'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'

const engine=resolve("node_modules/nexusengine")
const exports=JSON.parse(readFileSync(engine+'/package.json')).exports
export const bundle=options=>build({
  ...options,
  bundle:true,format:'esm',minify:true,target:'es2022',
  alias:{kits:resolve(process.env.FACTORY_SOURCE??'node_modules/@luminarylabs/nexusfactory-kits')+'/src'},
  plugins:[{name:'engine-exports',setup(api){
    api.onResolve({filter:/^nexusengine(\/|$)/},({path})=>{
      const relative=exports[path.replace(/^nexusengine/,'.')]
      if(!relative)throw Error('Unknown Engine export '+path)
      return {path:resolve(engine,relative)}
    })
  }}]
})
