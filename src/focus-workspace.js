const body=document.body;
const state={library:false,inspector:false,focus:false};
let beforeFocus=null;
const toggleButtons=[...document.querySelectorAll('[data-workspace-toggle]')];
const focusButton=document.getElementById('workspace-focus');
const focusExit=document.getElementById('focus-exit');
function render(){
  body.classList.toggle('library-collapsed',state.library);
  body.classList.toggle('inspector-collapsed',state.inspector);
  body.classList.toggle('focus-workspace',state.focus);
  for(const button of toggleButtons){
    const key=button.dataset.workspaceToggle;
    const expanded=key==='library'?!state.library:!state.inspector;
    button.setAttribute('aria-expanded',String(expanded));
    button.setAttribute('aria-pressed',String(!expanded));
  }
  focusButton?.setAttribute('aria-pressed',String(state.focus));
  focusButton?.setAttribute('aria-label',state.focus?'Exit focused preview':'Focus final output');
  if(focusExit)focusExit.hidden=!state.focus;
}
function togglePanel(key){
  if(!(key in state))return;
  state[key]=!state[key];
  if(state.focus){state.focus=false;beforeFocus=null;}
  render();
}
for(const button of toggleButtons)button.addEventListener('click',()=>togglePanel(button.dataset.workspaceToggle));
function enterFocus(){
  if(state.focus){exitFocus();return;}
  beforeFocus={library:state.library,inspector:state.inspector};
  state.focus=true;state.library=true;state.inspector=true;render();
}
function exitFocus(){
  if(!state.focus)return;
  state.focus=false;
  if(beforeFocus){state.library=beforeFocus.library;state.inspector=beforeFocus.inspector;}
  beforeFocus=null;render();
}
focusButton?.addEventListener('click',enterFocus);
focusExit?.addEventListener('click',exitFocus);
document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&state.focus){event.preventDefault();exitFocus();}
});
let editRelease;
function markEditing(){
  body.classList.add('is-editing');
  clearTimeout(editRelease);
  editRelease=setTimeout(()=>body.classList.remove('is-editing'),420);
}
document.addEventListener('input',event=>{
  if(event.target.matches('#controls input,#controls select,#advanced-controls input,#advanced-controls select,#forge-seed'))markEditing();
},true);
document.addEventListener('change',event=>{
  if(event.target.matches('#controls input,#controls select,#advanced-controls input,#advanced-controls select,#forge-seed'))markEditing();
},true);
function setWorkState(next){
  for(const key of ['generating','validating','exporting','ready','error'])body.classList.toggle('is-'+key,key===next);
}
const artifactStatus=document.getElementById('artifact-bar');
if(artifactStatus){
  const observer=new MutationObserver(()=>{
    const value=artifactStatus.textContent.toLowerCase();
    if(artifactStatus.classList.contains('error'))setWorkState('error');
    else if(value.includes('generat'))setWorkState('generating');
    else if(value.includes('validat'))setWorkState('validating');
    else if(value.includes('export'))setWorkState('exporting');
    else if(value.includes('ready')||value.includes('saved')||value.includes('exported'))setWorkState('ready');
    else setWorkState('idle');
  });
  observer.observe(artifactStatus,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['class']});
}
const batchStatus=document.getElementById('batch-status');
if(batchStatus){
  const observer=new MutationObserver(()=>{
    const value=batchStatus.textContent.toLowerCase();
    const first=value.split('/')[0].trim();
    const active=first!==''&&Number.isFinite(Number(first))&&!value.includes('finished')&&!value.includes('cancelled');
    body.classList.toggle('is-batch-running',active);
  });
  observer.observe(batchStatus,{childList:true,subtree:true,characterData:true});
}
render();
