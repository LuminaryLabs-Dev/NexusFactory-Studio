import * as T from 'three'
import {createXRRig,sampleWebXR} from 'nexusengine/domains/xr'
import {generateFixture} from 'kits/kestrel/fixtures.js'
import {solveCoupled} from 'nexusengine/domains/physics/solver'
import {stage} from './stage.js'
import {room,actuate} from './room.js'
import {ids,bays,titles,clamp,step,trial,integrate,playerFrame} from './trials.js'

const $=id=>document.getElementById(id)
const canvas=$('scene'),bench=stage(canvas),{renderer,camera,scene}=bench
const ray=new T.Raycaster(),mouse=new T.Vector2(0,0),keys=new Set()
const holders=new Map(),stations=new Map()
const rotation=[0,0,0,1],v=()=>new T.Vector3()
let id='lever',seed=47,height=1.64,rig,meta,body,stroke,yaw,pitch,zoom,rotationY,elapsed,carry
let pointer=null,panorama=false,hall,walk=v(),focus,records=[],events=[],tests=[],frame=0
let base=0,preview=0,playback=null,pulse=0,tracking=true,docked=false
const hands={},palms={}
for(const side of ['left','right']){
  const point=new T.Mesh(new T.SphereGeometry(.014),new T.MeshBasicMaterial({color:0x81ffe2}))
  scene.add(point);hands[side]=point
  // Tracked controller proxy and ray. Never offset the immersive camera.
  const grip=new T.Group()
  const palm=new T.Mesh(new T.BoxGeometry(.061,.04,.095),new T.MeshStandardMaterial({color:0x407881}))
  const strip=new T.Mesh(new T.BoxGeometry(.062,.043,.009),new T.MeshBasicMaterial({color:0xa2f7d4}))
  strip.position.z=.03
  grip.add(palm,strip)
  const beam=new T.Line(new T.BufferGeometry().setFromPoints([v(),v()]),new T.LineBasicMaterial({color:0x9cfcde,transparent:true,opacity:.6}))
  scene.add(grip,beam)
  beam.frustumCulled=false
  grip.visible=beam.visible=false
  palms[side]={grip,beam,strip}
}
for(const [group,items] of Object.entries(bays)){
  const label=document.createElement('span')
  label.textContent=group;document.querySelector('nav').append(label)
  for(const key of items){
    const btn=document.createElement('button')
    btn.innerHTML='<em>'+String(ids.indexOf(key)+1).padStart(2,'0')+'</em>'+titles[key]
    btn.onclick=()=>select(key)
    stations.set(key,btn)
    document.querySelector('nav').append(btn)
  }
}

function select(key,reset=true){
  id=key;docked=false
  if(reset){
    seed=clamp(Math.floor(Number($('seed').value)),0,4294967295)
    $('seed').value=seed
    height=Number($('height').value)
    hall?.dispose();hall=null
    rig?.dispose();rig=createXRRig({body:{height}})
    walk.set(0,0,0)
    records=[];events=[];tests=[];playback=null
    $('result').textContent=''
    holders.clear();pointer=null;pulse=0
  }
  if(panorama&&!hall)hall=room(scene,seed,height)
  bench.platform.visible=!panorama
  if(hall)hall.ring.visible=panorama
  meta=bench.load(id,seed,height)
  const {interaction:spec}=meta.fixture
  stroke=hall?.entries[id].value??0
  body={position:[...meta.initial],velocity:[0,0,0],inverseMass:1/(spec.mass||1)}
  if(meta.loose&&panorama)body.position[1]=meta.bottom
  if(reset){
    pitch=panorama?.12:.25
    yaw=panorama?ids.indexOf(id)*2*Math.PI/ids.length:.36
    zoom=1
  }
  base=0;elapsed=carry=rotationY=preview=0
  for(const [k,b] of stations)b.setAttribute('aria-pressed',k===id)
  $('title').textContent=titles[id]
  $('tag').textContent='Bay '+String(ids.indexOf(id)+1).padStart(2,'0')+' / '+(panorama?'Room':'Bench')
  $('room').textContent=panorama?'Bench':'Room'
  $('spec').textContent=spec.constraint.type+' · '+spec.ownership+'\n'+spec.collider.size.map(n=>Math.round(n*1000)).join(' × ')+' mm\n'+spec.actions.join(' · ')+'\nOutput → '+spec.output
  $('use').textContent=meta.loose?'Lift · F':id==='seat'?'Sit · F':'Use · F'
  $('state').textContent=panorama?'WASD to walk · Drag to turn · Tap a station':'Drag the fixture or press F'
}
function target(){
  ray.setFromCamera(mouse,camera)
  if(panorama)return hall.hit(ray)
  const point=bench.hit(ray)
  if(point)return {id,point}
}
function point(e){
  const r=canvas.getBoundingClientRect()
  mouse.set((e.clientX-r.left)*2/r.width-1,1-(e.clientY-r.top)*2/r.height)
}
canvas.onpointerdown=e=>{
  if(pointer||playback)return
  canvas.setPointerCapture(e.pointerId);point(e)
  const hit=target()
  if(hit&&hit.id!==id)select(hit.id,false)
  pointer={input:e.pointerId,grip:!!hit,start:mouse.clone(),down:true}
  sample()
}
canvas.onpointermove=e=>{
  const last=mouse.clone();point(e)
  if(pointer&&!pointer.grip){
    yaw-=(mouse.x-last.x)*(panorama?-1:2)
    pitch=clamp(pitch+(mouse.y-last.y)*(panorama?1:-1),-1.1,1.2)
  }
  if(pointer?.grip)sample()
}
canvas.onpointerup=e=>{if(pointer?.input===e.pointerId){pointer=null;sample()}}
canvas.onpointercancel=()=>{pointer=null;sample(true)}
canvas.onwheel=e=>{e.preventDefault();zoom=clamp(zoom*Math.exp(-e.deltaY*.001),.48,2.5)}
$('options').onclick=()=>{$('options').setAttribute('aria-expanded',$('inspector').classList.toggle('open'))}
$('room').onclick=()=>{panorama=!panorama;select(id)}
$('reset').onclick=()=>select(id)
for(const k of ['seed','height','side'])$(k).onchange=()=>select(id)
$('tracked').onchange=()=>{tracking=$('tracked').checked;sample()}
$('use').onclick=()=>{pulse=performance.now()+240;sample()}
window.addEventListener('keydown',e=>{
  if(['INPUT','SELECT'].includes(e.target.tagName))return
  keys.add(e.code)
  if(e.code==='KeyF'&&!e.repeat)sample()
})
window.addEventListener('keyup',e=>{keys.delete(e.code);if(e.code==='KeyF')sample()})
window.addEventListener('blur',()=>{keys.clear();pointer=null;pulse=0;if(!renderer.xr.isPresenting)sample(true)})

// Front elevation of the actual tracked samples in player space.
const mirror=$('trackingView'),ctx=mirror.getContext('2d')
$('mirror').onchange=()=>{mirror.hidden=!$('mirror').checked}
function reflect(state){
  ctx.clearRect(0,0,300,240)
  ctx.strokeStyle='#3c5861';ctx.lineWidth=1
  for(let y=0;y<=10;y++){
    ctx.beginPath();ctx.moveTo(0,220-20*y);ctx.lineTo(300,220-20*y);ctx.stroke()
  }
  const transform=p=>[150+(p[0]-state.body.position[0])*100,220-(p[1]-state.body.position[1])*100]
  const dot=(xy,r,color)=>{ctx.fillStyle=color;ctx.beginPath();ctx.arc(...xy,r,0,Math.PI*2);ctx.fill()}
  const [x,y]=transform(state.head.position)
  dot([x,y],10,'#f9edcf')
  ctx.lineWidth=6;ctx.strokeStyle='#779097'
  ctx.beginPath();ctx.moveTo(x,y+14);ctx.lineTo(x,Math.min(214,y+76));ctx.stroke()
  for(const [side,h] of Object.entries(state.hands)){
    if(!h.tracked)continue
    const tip=transform(h.position)
    ctx.beginPath();ctx.moveTo(x+(side==='left'?-14:14),y+23);ctx.lineTo(...tip);ctx.stroke()
    dot(tip,8,h.heldTargetId?'#ff9e61':'#a3f7d1')
  }
  ctx.fillStyle='#bcd9d7';ctx.font='bold 16px monospace';ctx.fillText('RIG   /   20 CM GRID',10,19)
}

function keyPosition(){
  if(panorama)return hall.entries[id].carrier.getWorldPosition(v())
  return bench.carrier.getWorldPosition(v())
}

function sample(lost=false,xr=null,dt=.016){
  if(playback||!rig||(!xr&&renderer.xr.isPresenting))return
  let input
  if(xr){
    input=sampleWebXR(xr,renderer.xr.getReferenceSpace(),{frame:++frame,dt,resolve:(side,hand)=>{
      const pose=hand.ray??hand
      ray.ray.origin.fromArray(pose.position)
      ray.ray.direction.set(0,0,-1).applyQuaternion(new T.Quaternion().fromArray(pose.rotation))
      // Use fingertip contact first. Ray selection remains available beyond arm's reach.
      const tip=hand.joints?.['index-finger-tip']?.position??hand.position
      const near=hall.contact(v().fromArray(tip))
      const hit=near??hall.hit(ray)
      hands[side].position.copy(hit?.point??ray.ray.at(.5,v()))
      if(hit&&hand.pressed&&!holders.size&&hit.id!==id)select(hit.id,false)
      return hit?.id===id?id:null
    }})
    input.move=[0,0,0]
    input.targets=playerFrame(0,null,null,id).targets
    for(const side of Object.keys(hands)) {
      hands[side].visible=input.hands[side].tracked
      input.hands[side].intent='grab'
    }
  }else{
    const pad=navigator.getGamepads?.()[0]
    const command=keys.has('KeyF')||pulse>performance.now()||pad?.buttons[0]?.pressed
    const pressed=!!(pointer?.grip||command)
    const side=$('side').value.toLowerCase()
    const hit=target()
    focus=hit?.id
    canvas.style.cursor=hit?'pointer':'grab'
    if(command&&!holders.size&&focus&&focus!==id&&!pulse&&!(id==='seat'&&stroke))select(focus,false)
    const pos=hit?.point?.clone()??keyPosition()
    if(pointer?.grip)pos.copy(ray.ray.at(camera.position.distanceTo(keyPosition()),v()))
    if(command&&!hit)pos.copy(keyPosition())
    hands[side].visible=!!(tracking&&hit&&!command)
    hands[side].position.copy(hit?.point??pos)
    hands[side].scale.setScalar(panorama?1:Math.min(meta.extent*1.5,1))
    hands[side==='left'?'right':'left'].visible=false
    input=playerFrame(++frame,{position:camera.position.toArray(),rotation:camera.quaternion.toArray()},
      {[side]:{tracked:tracking&&!lost,position:pos.toArray(),rotation,pressed,targetId:pressed||focus===id?id:null,intent:'grab'}},id)
    input.dt=dt
  }
  input.mode=id==='seat'&&stroke>.5?'seated':'grounded'
  if(id==='handrail'&&holders.size){
    input.mode='climbing'
    input.anchor=holders.keys().next().value
  }
  input.origin={position:[base,0,0],rotation}
  if(!xr&&panorama&&input.mode!=='climbing')input.teleport=walk.toArray()
  const {events:changes,state}=rig.update(input)
  for(const side of ['left','right']){
    const {grip,beam,strip}=palms[side],h=state.hands[side]
    grip.visible=beam.visible=!!xr&&h.tracked
    if(!grip.visible)continue
    grip.position.fromArray(h.position)
    grip.quaternion.fromArray(h.rotation)
    strip.material.color.set(h.heldTargetId?0xffb17f:0xa2f7d4)
    const attr=beam.geometry.attributes.position
    attr.setXYZ(0,...(h.ray?.position??h.position));attr.setXYZ(1,...hands[side].position.toArray())
    attr.needsUpdate=true
  }
  if($('mirror').checked)reflect(state)

  if(panorama&&!xr&&input.mode==='climbing')walk.fromArray(state.body.position).clampLength(0,2.46)
  for(const e of changes){
    if(e.type.startsWith('hover'))continue
    events.push(e);if(events.length>500)events.shift()
    $('state').textContent=titles[id]+' · '+e.interactorId+' hand · '+e.type
    if(e.type==='grab'){
      docked=false
      holders.set(e.interactorId,{start:input.hands[e.interactorId].position,offset:body.position.slice(),stroke})
      if(id==='button'||id==='handrail')stroke=1
      if(meta.loose){
        body.position[1]=meta.initial[1];body.velocity=[0,0,0]
        rotationY+=.5
      }
    }else if(['release','cancel'].includes(e.type)){
      const h=holders.get(e.interactorId)
      holders.delete(e.interactorId)
      if(!holders.size){
        if(e.type==='release'&&h&&!h.moved&&!meta.loose)stroke=stroke>.5?0:1
        if(id==='button'||id==='handrail')stroke=0
        if(meta.loose){
          body.velocity=[0,e.type==='release'?.43:0,0]
          if(id==='cell'&&e.type==='release'&&Math.abs(body.position[0])<.055){
            body.position=[0,meta.bottom,0];body.velocity=[0,0,0];docked=true
            $('state').textContent='Inserted · socket powered'
          }
        }
      }
    }
  }
  for(const [side,grip] of holders){
    const ptr=input.hands[side]
    const delta=xr?v().fromArray(ptr.position).sub(v().fromArray(grip.start)):
      pointer?new T.Vector3().set(mouse.x-pointer.start.x,mouse.y-pointer.start.y,0):v()
    if(delta.length()>.018)grip.moved=true
    if(!grip.moved)continue
    if(meta.loose){
      body.position[0]=clamp(grip.offset[0]+delta.x*.38,-.17,.17)
      body.position[1]=clamp(grip.offset[1]+delta.y*.43,meta.bottom,meta.initial[1]+.19)
    }else if(!['button','seat','handrail'].includes(id)){
      stroke=clamp(grip.stroke+(delta.x+delta.y+delta.z)*(xr?4:1.65))
    }
  }
}
function draw(dt){
  elapsed+=dt
  if(playback){
    const rec=playback.frames[Math.min(Math.floor((performance.now()-playback.start)/40),playback.frames.length-1)]
    stroke=rec.stroke;body.position=[...rec.position];rotationY=rec.rotation;base=rec.base
    if(performance.now()-playback.start>40*playback.frames.length){playback=null;$('state').textContent='Replay complete';body.velocity=[0,0,0]}
  }else{
    if(meta.loose&&!holders.size&&!docked){
      carry+=dt
      while(carry>=step){
        body=integrate(solveCoupled,body,+$('gravity').value,meta.bottom)
        carry-=step
      }
    }
    base=$('motion').checked?Math.sin(elapsed)*Math.min(.23,meta.extent*.28):0
    if(elapsed-preview>=.04){
      preview=elapsed
      records.push({frame,id,position:[...body.position],stroke,rotation:rotationY,base})
      if(records.length>300)records.shift()
    }
  }
  const shown=meta.loose?body.position[1]-meta.bottom:stroke
  $('value').textContent=meta.loose?shown.toFixed(3)+' m':Math.round(shown*100)+' %'
  $('bar').style.width=clamp(meta.loose?shown/.45:shown)*100+'%'
  if(id==='seat')$('use').textContent=stroke>.5?'Stand · F':'Sit · F'
  if(panorama){
    const entry=hall.entries[id]
    entry.value=stroke
    actuate(entry.root,entry.joint,stroke)
    entry.label.material.color.set(stroke>.5?0xffbd6c:0xffffff)
    entry.carrier.position.x=base+body.position[0]
    entry.carrier.position.y=entry.rest+body.position[1]-meta.bottom
    entry.carrier.rotation.y=id==='seat'?Math.PI:rotationY
    if(!meta.loose)entry.carrier.position.y=entry.rest
    $('bounds').disabled=$('anchors').disabled=true
    if(!renderer.xr.isPresenting){
      const axis=(a,b)=>Number(keys.has(a))-Number(keys.has(b))
      walk.add(v().set(axis('KeyD','KeyA'),0,axis('KeyS','KeyW')).applyAxisAngle(v().set(0,1,0),yaw).multiplyScalar(dt*1.5)).clampLength(0,2.46)
      const seated=id==='seat'&&stroke>.5
      camera.position.copy(walk);camera.position.y=height
      if(seated){
        const seat=hall.entries.seat.carrier
        seat.getWorldPosition(camera.position)
        camera.position.y=height*.7
      }
      camera.rotation.set(-pitch,yaw+(seated?Math.PI:0),0,'YXZ')
      camera.fov=72
      camera.aspect=canvas.clientWidth/canvas.clientHeight;camera.updateProjectionMatrix()
      const d=renderer.getPixelRatio()
      if(canvas.width!==Math.floor(canvas.clientWidth*d)||canvas.height!==Math.floor(canvas.clientHeight*d))renderer.setSize(canvas.clientWidth,canvas.clientHeight,false)
    }
  }else{
    $("bounds").disabled=$("anchors").disabled=false
    camera.fov=42
    bench.update({pitch,yaw,zoom,stroke,point:body.position,rotation:rotationY,base,
      drawBounds:$('bounds').checked,drawAnchors:$('anchors').checked})
  }
  renderer.render(scene,camera)
}

$('replay').onclick=()=>{
  const frames=records.filter(x=>x.id===id)
  if(!frames.length||holders.size)return
  playback={frames,start:performance.now()};$('state').textContent='Playback · last 12 seconds'
}
$('stress').onclick=async()=>{
  $('stress').disabled=true;tests=[]
  const key=id,start=Math.min(seed,4294967196),rows=tests
  try{
    for(let i=0;i<100;i++){
      if(rows!==tests)return
      rows.push(trial(createXRRig,generateFixture,solveCoupled,key,start+i))
      if(i%10===9){
        $('result').textContent=rows.length+' / 100'
        await new Promise(requestAnimationFrame)
      }
    }
    if(rows===tests)$('result').textContent='100 / 100 passed · Seed replay, rig input & gravity probe'
  }catch(e){$('result').textContent='Failed at '+(start+rows.length)+' · '+e.message}
  finally{$('stress').disabled=false}
}
$('export').onclick=()=>{
  const report={id,seed,docked,tracking,environment:{height,gravity:+$('gravity').value},fixture:meta.fixture.interaction,
    rig:rig.snapshot(),events,records,tests,immersive:renderer.xr.isPresenting}
  const link=document.createElement('a')
  link.download='XR-'+id+'-'+seed+'.json'
  link.href=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}))
  link.click();setTimeout(()=>URL.revokeObjectURL(link.href),2000)
}
async function prepareVR(){
  const button=$('vr')
  let available=false
  try{available=await navigator.xr?.isSessionSupported('immersive-vr')}catch{}
  button.textContent=available?'Enter VR':'VR unavailable'
  button.disabled=!available
  button.onclick=async()=>{
    try{
      const session=await navigator.xr.requestSession('immersive-vr',{requiredFeatures:['local-floor'],optionalFeatures:['hand-tracking']})
      panorama=true;select(id)
      camera.position.set(0,0,0);camera.rotation.set(0,0,0)
      session.addEventListener('end',()=>{panorama=false;select(id)},{once:true})
      await renderer.xr.setSession(session)
    }catch(e){$('state').textContent='VR session unavailable · '+e.message}
  }
}
select(id)
prepareVR()
let last=0,frames=0,since=0
renderer.setAnimationLoop((now,xr)=>{
  const dt=clamp((now-last)/1000,0,.1);last=now
  if(pulse&&pulse<performance.now())pulse=0
  sample(false,xr,dt)
  draw(dt)
  frames++
  if(now-since>1000){
    $('rate').textContent=Math.round(frames*1000/(now-since))+' fps'
    frames=0;since=now
  }
})
