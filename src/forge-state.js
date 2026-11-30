export const STORAGE_KEY = 'nexusfactory.forge.v1';
export const MAX_VARIANTS = 1000;
const hashPattern = /^sha256:[a-f0-9]{64}$/i;
const keyFor = (r) => `${r.kitId}:${r.hash}`;
export function emptyProgress() { return { version: 1, variants: [] }; }
function validEntry(r) { return typeof r?.kitId === 'string' && r.kitId.length > 0 && hashPattern.test(r.hash ?? '') && typeof r.seed === 'string' && r.seed.length > 0 && r.params && typeof r.params === 'object' && !Array.isArray(r.params); }
export function readProgress(storage) {
  try {
    const data = JSON.parse(storage?.getItem(STORAGE_KEY) ?? 'null');
    if (data?.version !== 1 || !Array.isArray(data.variants)) return emptyProgress();
    const seen = new Set(); const variants = [];
    for (const r of data.variants) if (validEntry(r) && !seen.has(keyFor(r)) && variants.length < MAX_VARIANTS) { seen.add(keyFor(r)); variants.push({kitId:r.kitId, hash:r.hash, seed:r.seed, params:structuredClone(r.params), version:String(r.version ?? ''), fingerprint:typeof r.fingerprint==='string'?r.fingerprint:null, saved:r.saved === true}); }
    return {version:1, variants};
  } catch { return emptyProgress(); }
}
export function persistProgress(storage, progress) { try { if (!storage) return false; storage.setItem(STORAGE_KEY, JSON.stringify(progress)); return true; } catch { return false; } }
export function recordValidated(progress, manifest, artifact, validation) {
  if (validation?.valid !== true || !Array.isArray(validation.checks) || !validation.checks.length || !validation.checks.every(c => c?.pass === true) || artifact?.kitId !== manifest?.id) return { progress, added:false };
  const entry = { kitId:manifest.id, hash:artifact.deterministicHash, seed:artifact.seed, params:artifact.params, version:String(manifest.version ?? ''), fingerprint:manifest.contentFingerprint??null, saved:false };
  if (!validEntry(entry) || progress.variants.some(r => keyFor(r) === keyFor(entry))) return {progress,added:false};
  if (progress.variants.length >= MAX_VARIANTS) return {progress,added:false,full:true};
  return { progress:{version:1,variants:[...progress.variants,structuredClone(entry)]}, added:true };
}
export function toggleSaved(progress, kitId, hash) {
  return {version:1,variants:progress.variants.map(r=>r.kitId===kitId&&r.hash===hash?{...r,saved:!r.saved}:r)};
}
export function summarizeProgress(progress, catalog = [], kitId = null) {
  const ids = new Set(catalog.map(r=>typeof r==='string'?r:r.id));
  const valid = progress.variants.filter(r=>ids.has(r.kitId));
  const discovered = new Set(valid.map(r=>r.kitId)).size;
  const xp = valid.length*25;
  const current = valid.filter(r=>r.kitId===kitId).length;
  return {xp,level:1+Math.floor(xp/250),levelXp:xp%250,levelTarget:250,discovered,total:ids.size,unique:valid.length,saved:valid.filter(r=>r.saved).length,current,challenge:Math.min(current,5),challengeTarget:5};
}
export function artifactMetrics(artifact, validation, elapsed) {
  const s=artifact?.statistics??{}, result=[];
  if (artifact?.image) result.push(['Resolution',`${artifact.image.width} × ${artifact.image.height}`]);
  for(const [key,label] of [['meshCount','Meshes'],['triangleCount','Triangles'],['vertexCount','Vertices'],['materialCount','Materials'],['textureCount','Textures'],['frameCount','Frames']]) if(Number.isFinite(s[key])) result.push([label,s[key].toLocaleString('en-US')]);
  if(Number.isFinite(elapsed)&&elapsed>=0) result.push(['Generation',`${elapsed.toFixed(1)} ms`]);
  if(validation?.valid===true) result.push(['Validation',`${validation.checks?.filter(c=>c.pass).length??0}/${validation.checks?.length??0}`]);
  return result.slice(0,6);
}
