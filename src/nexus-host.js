// A single engine owns preview identity, runtime lifecycle and authoring receipts.
// Factory generators and renderer providers retain their existing responsibilities.
import {createEngine} from 'nexusengine';
import {createSpatialKit} from 'nexusengine/domains/spatial/contracts';
import {createAssetRegistryKit} from 'nexusengine/domains/asset';
import {createObjectRegistryKit} from 'nexusengine/domains/object/registry';
import {createPresentationKit} from 'nexusengine/domains/presentation/registry';
import {createWorldDomain} from 'nexusengine/domains/world/runtime';
import {createSceneKit} from 'nexusengine/domains/world/scene';
import {createAuthoringDomainContractKit} from 'nexusengine/domains/authoring/contract';
import {createAuthoringProjectDocumentKit} from 'nexusengine/domains/authoring/project';
export const ENGINE_REVISION='e26a7bc19cd8b91834ac7373fcd0fe6c1c27898e';
const hash=/^sha256:[a-f0-9]{64}$/i;
export function createNexusHost(){
 const engine=createEngine({kits:[createSpatialKit(),createAssetRegistryKit(),createObjectRegistryKit(),createPresentationKit(),createWorldDomain({childDomains:false}),createSceneKit({scenes:[{id:'factory-preview',kind:'procedural'}]}),createAuthoringDomainContractKit(),createAuthoringProjectDocumentKit({projectId:'factory-studio',maxHistory:32,maxReceipts:null})]});
 const {asset,object,scene,presentation,authoringProject:project}=engine.n;
 const candidates=new Map();let active=null,requestSequence=0,queue=Promise.resolve(),disposed=false;
 asset.registerProvider({id:'factory-artifact',version:'1',load(descriptor){const value=candidates.get(descriptor.id);if(!value||value.deterministicHash!==descriptor.contentHash)throw Error('Factory artifact provider hash mismatch');return {runtimeValue:value,receipt:{artifactHash:value.deterministicHash}};}});
 project.registerKind({id:'factory-recipe',version:1,normalize:c=>{if(!c||typeof c.kitId!=='string'||typeof c.seed!=='string'||!hash.test(c.artifactHash)||!c.params||typeof c.params!=='object')throw Error('Invalid Factory recipe');return structuredClone(c);},dependencies:()=>[]});
 project.registerOperation({id:'factory.recipe.write',domainPath:'n:authoring:project',parameters:{fields:['id','content','expectedRevision']},execute:(tx,a)=>tx.put({id:a.id,kind:'factory-recipe',schemaVersion:1,content:a.content},a.expectedRevision)});
 async function commit(manifest,artifact,preview,render,isCurrent){
  if(disposed||!isCurrent())return null;
  if(artifact?.kitId!==manifest?.id||!hash.test(artifact.deterministicHash??'')||!['mesh-3d','image-2d','sprite-2d'].includes(preview))throw Error('Invalid Factory preview identity or type');
  const id=active?.assetId==='factory-preview-a'?'factory-preview-b':'factory-preview-a';
  await asset.invalidate(id);if(disposed||!isCurrent())return null;
  candidates.set(id,artifact);
  let committed=false;try{
   asset.registerAsset({id,type:preview,version:manifest.version??'1',providerId:'factory-artifact',contentHash:artifact.deterministicHash,source:{kitId:manifest.id,seed:artifact.seed},cache:{enabled:false}});
   const loadReceipt=await asset.request(id);if(disposed||!isCurrent())return null;
   const value=asset.getValue(id);if(value!==artifact||asset.getStatus(id)!=='ready')throw Error('NexusEngine did not resolve the selected artifact');
   // Renderer providers consume the Engine-owned runtime value, never a second generated copy.
   const result=render(value);if(result?.supported===false)throw Error('Preview provider does not support the artifact');
   const bounds=artifact.bounds??{min:[0,0,0],max:[artifact.image.width,artifact.image.height,0]};
   const record=object.register({id:'factory-active-object',objectType:preview,geometry:{descriptorId:id,contentHash:artifact.deterministicHash},bounds,metadata:{kitId:manifest.id},lifecycle:{status:'active'}});
   const descriptorCheck=object.validate(record);if(!descriptorCheck.valid)throw Error(`Object validation failed: ${descriptorCheck.errors.join('; ')}`);
   const recipe={kitId:manifest.id,kitVersion:manifest.version??null,manifestFingerprint:manifest.contentFingerprint??null,seed:artifact.seed,params:artifact.params,artifactHash:artifact.deterministicHash};
   const prior=project.listDocuments().find(d=>d.id==='active-recipe');const args={id:'active-recipe',content:recipe,...(prior?{expectedRevision:prior.revision}:{})};
   const authoringReceipt=project.execute({requestId:`factory-preview:${++requestSequence}`,epoch:project.context().epoch,operations:[{id:'factory.recipe.write',args}]});
   if(authoringReceipt.status!=='completed')throw Error('Engine rejected recipe transaction');
   scene.registerScene({id:'factory-preview',kind:'procedural',descriptors:{assetId:id,objectId:record.id,preview},metadata:{kitId:manifest.id}});
   presentation.configure({preview,assetId:id,objectId:record.id});
   const previous=active;active=Object.freeze({engineRevision:ENGINE_REVISION,assetId:id,objectId:record.id,artifactHash:artifact.deterministicHash,kitId:manifest.id,assetReceipt:loadReceipt,recipeRevision:project.getDocument('active-recipe')?.revision??null});committed=true;
   if(previous&&previous.assetId!==id){await asset.invalidate(previous.assetId);candidates.delete(previous.assetId);}
   return active;
  }finally{if(!committed){await asset.invalidate(id);candidates.delete(id);}}
 }
 return Object.freeze({engine,present(manifest,artifact,preview,render,{isCurrent=()=>true}={}){const next=queue.then(()=>commit(manifest,artifact,preview,render,isCurrent));queue=next.catch(()=>{});return next;},get active(){return active;},get recipe(){return project.listDocuments().some(d=>d.id==='active-recipe')?project.getDocument('active-recipe'):null;},tick(delta,viewer){if(disposed)return;const dt=Math.max(0,Math.min(.1,Number.isFinite(delta)?delta:0));engine.tick(dt);viewer?.advance?.(dt);},clear(){const next=queue.then(async()=>{if(active)await asset.invalidate(active.assetId);active=null;candidates.clear();object.remove('factory-active-object');presentation.reset();scene.registerScene({id:'factory-preview',kind:'procedural'});});queue=next.catch(()=>{});return next;},dispose(){disposed=true;candidates.clear();engine.dispose?.();}});
}
