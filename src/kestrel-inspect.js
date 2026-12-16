import {bytesDigest,digest,download,encode,range,replay,saveImage,sheet} from './kestrel-sheet.js'

const el=id=>document.getElementById(id)
const text=(id,msg)=>{el(id).textContent=msg}
const pressed=(obj,on)=>obj.setAttribute('aria-pressed',String(on))
const number=id=>el(id).valueAsNumber
const tick=()=>new Promise(resolve=>requestAnimationFrame(resolve))

export async function inspect({rig,generate,kitIds,kitNames,source}){
  const main=rig(el('model'))
  let comparison,batchRig,id,current,collection,busy=false,cancel=false,revision=0
  const settings={yaw:0,pitch:0,x:0,y:0,zoom:1,bounds:false}
  function status(message,error=false){
    text('status',message)
    el('status').dataset.error=error
  }
  function guard(fn){
    return async (...args)=>{
      try{await fn(...args)}catch(err){status(err.message,true)}
    }
  }
  function camera(){
    return {...settings,view:el('view').value,mode:el('mode').value}
  }
  function draw(){
    if(el('preview').hidden) return
    for(const renderer of [main,comparison]){
      if(!renderer) continue
      const {clientWidth:w,clientHeight:h}=renderer.canvas
      if(!w || !h) continue
      const pixel=Math.min(2,devicePixelRatio,1700/Math.max(w,h))
      renderer.draw({...camera(),width:Math.round(w*pixel),height:Math.round(h*pixel)})
    }
  }
  function reset(){
    Object.assign(settings,{yaw:0,pitch:0,x:0,y:0,zoom:1})
    draw()
  }
  function showSheet(on){
    el('preview').hidden=on
    el('sheet').hidden=!on
    pressed(el('one'),!on)
    pressed(el('many'),on)
    if(!on) draw()
  }
  function pin(){
    if(comparison){
      comparison.dispose()
      comparison=null
      el('reference').hidden=true
      text('pin','Pin for comparison')
    }else{
      el('reference').hidden=false
      comparison=rig(el('ref'))
      comparison.load(current)
      text('pinned','Pinned · '+current.seed+' / LOD '+current.params.lod)
      text('pin','Clear comparison')
    }
    draw()
  }
  function selectKit(key){
    id=key
    el('mobile').value=id
    const i=kitIds.indexOf(id)
    text('title',kitNames[i])
    document.title=kitNames[i]+' · Kestrel | Nexus Factory'
    for(const [j,button] of Array.from(el('library').children).entries()) pressed(button,i===j)
    if(comparison) pin()
    setCollection(null)
    el('view').value='studio'
    el('view').querySelector('[value=eye]').disabled=!['interior','cockpit'].includes(id)
    reset()
  }
  function params(){
    const values={value:number('value'),wear:number('wear'),gravity:number('gravity'),
      lod:+el('lod').value,reality:+el('reality').value}
    if(el('family').value!=='') values.family=+el('family').value
    return values
  }
  function present(artifact,verified=false){
    const info=main.load(artifact)
    current=artifact
    const {seed,version,params:p}=artifact
    text('code','Kestrel / '+String(kitIds.indexOf(id)+1).padStart(2,'0')+' · v'+version)
    text('tag','Seed '+seed+' / LOD '+p.lod)
    text('v',Math.round(p.value*100)+'%')
    text('w',Math.round(p.wear*100)+'%')
    text('parts',artifact.count.toLocaleString())
    text('tris',info.triangles.toLocaleString())
    const mm=Math.max(...info.bounds)<1
    text('size',info.bounds.map(n=>(mm?n*1000:n).toFixed(mm?1:3)).join(' × ')+(mm?' mm':' m'))
    const item=++revision
    const query=new URLSearchParams({kit:id,seed,...params()})
    history.replaceState(null,'','?'+query)
    for(const tile of el('grid').children) if(tile.tagName==='BUTTON') pressed(tile,false)
    showSheet(false)
    status(verified?'Replay verified':'Generated')
    digest(artifact).then(hash=>{
      if(revision===item){
        status((verified?'Replay verified':'Generated')+' · Shipyard '+p.family+' · SHA-256 '+hash.slice(0,16))
        const index=collection?.manifest.seeds.findIndex(row=>row.sha256===hash)
        if(index>=0) pressed(el('grid').querySelectorAll('button')[index],true)
      }
    })
  }
  function update(){
    const seed=range(number('seed'),1)[0]
    present(generate(id,{...params(),seed}))
  }
  function select(key){
    if(busy) return
    const data=generate(key,{...params(),seed:range(number('seed'),1)[0]})
    selectKit(key)
    present(data)
  }
  async function reopen(manifest,index){
    const data=await replay(generate,manifest,index)
    if(id!==data.id) selectKit(data.id)
    el('seed').value=data.seed
    for(const key of ['value','wear','lod','gravity','reality']) el(key).value=data.params[key]
    el('family').value=manifest.inputs?.family ?? ''
    present(data,true)
  }
  function setCollection(next){
    collection=next
    const grid=el('grid')
    grid.replaceChildren()
    el('many').disabled=!next
    el('png').disabled=!next?.image
    el('json').disabled=!next
    if(!next) return
    const {manifest,image}=next
    text('caption','Seeds '+manifest.start+'–'+(manifest.start+99)+' · Select to verify and reopen.')
    if(image) grid.append(image)
    manifest.seeds.forEach(({seed},i)=>{
      const button=document.createElement('button')
      button.title='Reopen seed '+seed
      button.setAttribute('aria-label',button.title)
      if(image){
        const number=document.createElement('span')
        number.textContent=String(seed).padStart(3,'0')
        button.append(number)
      }else button.textContent=seed
      button.onclick=guard(()=>reopen(manifest,i))
      grid.append(button)
    })
  }
  function lock(on){
    busy=on
    for(const key of ['library','mobile','editor','start','one','open']) el(key).inert=on
    el('progress').hidden=!on
    text('batch',on?'Cancel':'Generate 100')
  }
  async function generateSheet(){
    if(busy){cancel=true;return}
    const start=number('start')
    range(start)
    const options={id,start,params:params()}
    generate(id,{...options.params,seed:start})
    try{
      cancel=false
      lock(true)
      el('progress').value=0
      setCollection(null)
      showSheet(true)
      text('caption','Rendering 100 seeds at 512 × 512 px each…')
      text('status','Preparing renderer…')
      batchRig??=rig(document.createElement('canvas'))
      const result=await sheet(options,generate,batchRig,async (n,image)=>{
        if(!el('grid').children.length) el('grid').append(image)
        el('progress').value=n
        status('Rendering '+n+' / 100')
        await tick()
        if(cancel) throw Error('Cancelled. Partial sheets are not saved.')
      },source)
      setCollection(result)
      status('100 seeds · 5120 × 5120 px · Save both files to keep the image and its replay inputs.')
    }catch(error){
      setCollection(null)
      showSheet(false)
      throw error
    }finally{lock(false)}
  }
  async function loadFile(){
    const files=Array.from(el('file').files)
    const file=files.find(f=>/\.json$/i.test(f.name))
    const png=files.find(f=>/\.png$/i.test(f.name))
    el('file').value=''
    if(!file) throw Error('Select the seed manifest JSON, with its optional PNG.')
    const manifest=JSON.parse(await file.text())
    if(!kitIds.includes(manifest.kitId)||manifest.seeds?.length!==100||
      !range(manifest.start).every((seed,i)=>manifest.seeds[i]?.seed===seed)) throw Error('Expected 100 consecutive Kestrel seeds.')
    let image
    if(png){
      if(await bytesDigest(await png.arrayBuffer())!==manifest.imageSHA256)
        throw Error('Sheet PNG does not match this seed manifest.')
      const bitmap=await createImageBitmap(png)
      if(bitmap.width!==5120||bitmap.height!==5120) throw Error('Expected a 5120 × 5120 sheet.')
      image=document.createElement('canvas')
      image.width=image.height=5120
      image.getContext('2d').drawImage(bitmap,0,0)
      bitmap.close()
    }
    await reopen(manifest,0)
    el('start').value=manifest.start
    setCollection({manifest,image,png})
    showSheet(true)
    status(image?'Image checksum matched. Select a tile to verify its model.':'Seed list loaded. Choose a seed to verify it or Generate 100 to rebuild the image.')
  }
  async function prepare(next){
    if(next.image && !next.png){
      const png=await encode(next.image)
      next.manifest.imageSHA256=await bytesDigest(await png.arrayBuffer())
      next.png=png
    }
    return next
  }
  text('source',source==='sibling'?'Local kit source':'Kits · '+source.slice(0,8))
  text('total',kitIds.length)
  kitIds.forEach((key,i)=>{
    const button=document.createElement('button')
    const num=document.createElement('span')
    num.textContent=String(i+1).padStart(2,'0')
    button.append(num,kitNames[i])
    button.onclick=guard(()=>select(key))
    el('library').append(button)
    el('mobile').add(new Option(kitNames[i],key))
  })
  el('mobile').onchange=guard(()=>select(el('mobile').value))
  const query=new URLSearchParams(location.search)
  for(const key of ['seed','value','wear','lod','gravity','reality','family']){
    const field=el(key)
    if(query.has(key)) field.value=query.get(key)
    field.onchange=guard(update)
    if(field.type==='range'){
      let pending
      field.oninput=()=>{
        text(key[0],Math.round(number(key)*100)+'%')
        clearTimeout(pending)
        pending=setTimeout(guard(update),90)
      }
      field.onchange=guard(()=>{clearTimeout(pending);update()})
    }
  }
  for(const [key,delta] of [['prev',-1],['next',1]]) el(key).onclick=guard(()=>{
    el('seed').value=range(number('seed')+delta,1)[0]
    update()
  })
  el('one').onclick=()=>showSheet(false)
  el('many').onclick=()=>showSheet(true)
  el('batch').onclick=guard(generateSheet)
  el('batch').disabled=false
  el('open').onclick=()=>el('file').click()
  el('file').onchange=guard(loadFile)
  el('png').onclick=guard(async ()=>download((await prepare(collection)).png,'Contact-Sheet-100.png'))
  el('json').onclick=guard(async ()=>download(new Blob([JSON.stringify((await prepare(collection)).manifest,null,2)],{type:'application/json'}),'Seed-Manifest.json'))
  el('view').onchange=reset
  el('mode').onchange=()=>{
    if(el('mode').value!=='surface'){
      settings.bounds=false
      pressed(el('bounds'),false)
    }
    draw()
  }
  el('reset').onclick=reset
  el('pin').onclick=guard(pin)
  el('bounds').onclick=()=>{
    settings.bounds=!settings.bounds
    pressed(el('bounds'),settings.bounds)
    el('mode').value='surface'
    draw()
  }
  el('closeup').onclick=guard(async ()=>{
    try{
      main.draw({...camera(),width:2048,height:2048})
      await saveImage(main.canvas,id+'-'+current.seed)
    }finally{draw()}
  })
  const resize=new ResizeObserver(draw)
  for(const canvas of [el('model'),el('ref')]){
    resize.observe(canvas)
    canvas.onpointerdown=e=>canvas.setPointerCapture(e.pointerId)
    canvas.onpointermove=e=>{
      if(!canvas.hasPointerCapture(e.pointerId)) return
      if(e.shiftKey){
        settings.x-=e.movementX/canvas.clientHeight/settings.zoom
        settings.y+=e.movementY/canvas.clientHeight/settings.zoom
      }else{
        settings.yaw-=e.movementX*.009
        settings.pitch=Math.max(-1.22,Math.min(1.22,settings.pitch+e.movementY*.008))
      }
      draw()
    }
    canvas.onwheel=e=>{
      e.preventDefault()
      settings.zoom=Math.max(.65,Math.min(6,settings.zoom*Math.exp(-e.deltaY*.001)))
      draw()
    }
  }
  const initial=kitIds.includes(query.get('kit'))?query.get('kit'):'seat'
  try{select(initial)}catch(err){
    if(!query.size) throw err
    for(const key of ['seed','value','wear','gravity']) el(key).value=el(key).defaultValue
    for(const key of ['lod','reality','family']) el(key).selectedIndex=0
    select(initial)
    status('Invalid URL parameters. Restored default inputs.',true)
  }
}
