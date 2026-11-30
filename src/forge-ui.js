import { readProgress,persistProgress,recordValidated,toggleSaved,summarizeProgress,artifactMetrics } from './forge-state.js';
const $=id=>document.getElementById(id);
const node=(tag,cls,text)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el;};
const iconFor={All:'▦',Recent:'◷',Favorites:'☆',Creatures:'◈',Materials:'▱',Nature:'♧',Scenes:'▧',Structures:'▥',Textures:'▩',VFX:'✧',Weapons:'⌁',Vehicles:'◫',Animation:'▷',Props:'◇'};
export function decorateCard(item, category) { const art=node('span','kit-emblem',iconFor[category]??'◇');art.setAttribute('aria-hidden','true');item.prepend(art); }
export function decorateCategory(item, category) {const art=node('span','nav-emblem',iconFor[category]??'◇');art.setAttribute('aria-hidden','true');item.prepend(art);}
export function createForge({catalog,selectLibrary,restore,viewer}) {
  let storage;try{storage=globalThis.localStorage;}catch{}
  let progress=readProgress(storage), manifest=null, artifact=null, tab='parameters';
  let status='';
  const save=()=>{if(!persistProgress(storage,progress))status='Progress is session-only (storage unavailable).';};
  const activeCatalog=()=>{try{return catalog();}catch{return [];}};
  function updateProgress(){
    const s=summarizeProgress(progress,activeCatalog(),manifest?.id);
    $('forge-level').textContent=`LV ${s.level}`;$('forge-xp').textContent=`${s.levelXp} / ${s.levelTarget} XP`;$('forge-xp-bar').value=s.levelXp;
    $('forge-discovery').textContent=`${s.discovered} / ${s.total}`;$('forge-discovery-bar').max=Math.max(1,s.total);$('forge-discovery-bar').value=s.discovered;
    $('forge-count').textContent=`${s.unique} validated · ${s.saved} saved`;
    $('forge-challenge-name').textContent=manifest?`Create 5 unique ${manifest.displayName??manifest.id} variations`:'Select a generator to begin.';
    $('forge-challenge-bar').value=s.challenge;$('forge-challenge-count').textContent=`${s.challenge} / 5`;
    $('forge-challenge-status').textContent=status||(s.challenge===5?'Challenge complete':'+25 XP per unique validated variant');
    const entry=artifact&&manifest&&progress.variants.find(r=>r.kitId===manifest.id&&r.hash===artifact.deterministicHash);
    $('forge-save-variant').disabled=!entry;$('forge-save-variant').textContent=entry?.saved?'★ Saved — remove':'☆ Save variant';
    if(tab!=='parameters')renderList();
  }
  function selectTab(value){tab=value;for(const b of document.querySelectorAll('[data-forge-tab]'))b.setAttribute('aria-pressed',String(b.dataset.forgeTab===value));$('forge-parameters').hidden=value!=='parameters';$('forge-list').hidden=value==='parameters';if(value!=='parameters')renderList();}
  function recipeRow(r){const row=node('div','variant-row');const name=activeCatalog().find(m=>m.id===r.kitId)?.displayName??r.kitId;const label=node('div','variant-label');label.append(node('strong','',name),node('small','',`${r.hash.slice(-8)} · ${r.seed}`));const button=node('button','quiet','Load recipe');button.type='button';button.addEventListener('click',async()=>{try{await restore(structuredClone(r));selectTab('parameters');if($('forge-dialog').open)$('forge-dialog').close();}catch(e){status=String(e?.message??e);updateProgress();}});row.append(label,button);return row;}
  function renderList(){const root=$('forge-list');const entries=progress.variants.filter(r=>r.kitId===manifest?.id&&(tab!=='loadouts'||r.saved)).slice().reverse();root.replaceChildren(...entries.slice(0,50).map(recipeRow));if(!entries.length)root.append(node('p','forge-muted',tab==='loadouts'?'Save a validated variant to create a loadout.':'Generate and validate a variant to begin.'));}
  function showDialog(mode){const dialog=$('forge-dialog'),body=$('forge-dialog-body');$('forge-dialog-title').textContent=mode==='collection'?'Saved collection':'Forge missions';body.replaceChildren();if(mode==='collection'){const entries=progress.variants.filter(r=>r.saved).slice().reverse();body.append(...entries.map(recipeRow));if(!entries.length)body.append(node('p','forge-muted','No saved variants yet. Save one from the Forge.'));}else{const all=activeCatalog();for(const m of all){const n=progress.variants.filter(r=>r.kitId===m.id).length;const row=node('div','mission-row');const bar=node('progress');bar.max=5;bar.value=Math.min(5,n);row.append(node('strong','',m.displayName??m.id),bar,node('span','',`${Math.min(5,n)} / 5`));body.append(row);}}if(!dialog.open)dialog.showModal();}
  $('forge-dialog-close').addEventListener('click',()=>$('forge-dialog').close());
  $('forge-home').addEventListener('click',()=>selectTab('parameters'));
  $('forge-library').addEventListener('click',selectLibrary);
  $('forge-missions').addEventListener('click',()=>showDialog('missions'));
  $('forge-collection').addEventListener('click',()=>showDialog('collection'));
  for(const b of document.querySelectorAll('[data-forge-tab]'))b.addEventListener('click',()=>selectTab(b.dataset.forgeTab));
  for(const b of document.querySelectorAll('[data-view-command]'))b.addEventListener('click',()=>{const v=viewer();if(typeof v?.viewCommand!=='function')return;const active=v.viewCommand(b.dataset.viewCommand);if(typeof active==='boolean')b.setAttribute('aria-pressed',String(active));syncViewer();});
  $('forge-save-variant').addEventListener('click',()=>{if(!manifest||!artifact)return;progress=toggleSaved(progress,manifest.id,artifact.deterministicHash);save();updateProgress();});
  function syncViewer(){const enabled=Boolean(artifact)&&typeof viewer()?.viewCommand==='function';for(const b of document.querySelectorAll('[data-view-command]')){b.disabled=!enabled;if(b.dataset.viewCommand==="interior"){b.hidden=!enabled||!viewer()?.interior;if(!b.hidden)b.setAttribute("aria-pressed",String(!!viewer().interiorMode));}if(enabled&&['grid','wireframe','stage','lighting','pan','orbit'].includes(b.dataset.viewCommand)){const state=viewer().viewState?.();if(state&&b.dataset.viewCommand in state)b.setAttribute('aria-pressed',String(state[b.dataset.viewCommand]));}}}
  function select(m){manifest=m;artifact=null;status='';$('forge-title').textContent=m?.displayName??'Choose a generator';$('forge-subtitle').textContent=m?`${m.editor?.category??m.domainPath}  /  v${m.version??'—'}`:'PROCEDURAL WORKSHOP';$('forge-inspector-icon').textContent=iconFor[m?.editor?.category]??'◇';$('forge-metrics').replaceChildren();selectTab('parameters');updateProgress();syncViewer();}
  function accept(m,a,validation,elapsed){if(!manifest||m.id!==manifest.id)return;artifact=a;const recorded=recordValidated(progress,m,a,validation);progress=recorded.progress;if(recorded.added){status='+25 XP · new validated variant';save();}else if(recorded.full){status='Local variant history full; no additional XP will be recorded.';}else{status='Validated · existing variation';}const metrics=artifactMetrics(a,validation,elapsed);$('forge-metrics').replaceChildren(...metrics.map(([label,value])=>{const card=node('div','metric');card.append(node('span','',label),node('strong','',String(value)));return card;}));updateProgress();syncViewer();}
  updateProgress();syncViewer();
  function recordBatch(m,a,validation){const r=recordValidated(progress,m,a,validation);progress=r.progress;if(r.added)save();updateProgress();}
  return Object.freeze({select,accept,recordBatch,refresh:updateProgress,syncViewer});
}
