// SI units. Live gravity is independent of manufacturing parameters.
export const bays={
  Controls:['button','switch','dial','lever','indicator'],
  Handling:['orange','cell','container','tool'],
  Environment:['door','drawer','handrail'],
  Vehicle:['stick','throttle','seat']
}
export const titles={button:'Push button',switch:'Switch',dial:'Trim dial',lever:'Lever',indicator:'Indicator',orange:'Orange',cell:'Power cell',container:'Cargo case',tool:'Tool',door:'Bulkhead door',drawer:'Drawer',handrail:'Handrail',stick:'Flight stick',throttle:'Throttle',seat:'Pilot seat'}
export const ids=Object.values(bays).flat()
export const clamp=(v,lo=0,hi=1)=>Math.max(lo,Math.min(v,hi))
export const step=1/120

export function integrate(solve,body,gravity,bottom) {
  const velocity=body.velocity.slice()
  velocity[1]-=9.80665*gravity*step
  const touching=body.position[1]+velocity[1]*step<=bottom && velocity[1]<0
  const result=solve({step,bodies:[
    {id:'floor',position:[0,bottom,0],velocity:[0,0,0],inverseMass:0,rotation:[0,0,0,1]},
    {...body,id:'fixture',velocity,rotation:[0,0,0,1]}
  ],contacts:touching?[{a:'floor',b:'fixture',normal:[0,1,0],restitution:.24,threshold:.24,friction:.62}]:[]})
  if(!result.ok)throw Error('Contact solve failed')
  const next=result.bodies.find(b=>b.id==='fixture')
  if(touching)next.position[1]=bottom
  return next
}

export function playerFrame(frame,head,hands,id) {
  return {frame,dt:1/60,head,hands,move:[0,0,0],
    targets:[{id,enabled:true,maxHolders:id==='container'?2:1,intents:['grab','select']}]}
}

export function trial(createRig,generate,solve,id,seed) {
  const rig=createRig(),position=[0,1.3,-.45],rotation=[0,0,0,1]
  try{
    const test=generate(id,{seed}),repeated=generate(id,{seed})
    if(JSON.stringify(test)!==JSON.stringify(repeated))throw Error('Seed drift')
    const {collider,anchors}=test.interaction
    if(!collider.size.every(x=>Number.isFinite(x)&&x>0)||!anchors.length)throw Error('Invalid fixture')
    const seen=[]
    for(let frame=1;frame<=4;frame++){
      const side=seed%2?'left':'right',intent=seed%3?'grab':'select'
      const pose={position,rotation,pressed:frame===2,tracked:frame!==3||seed%5!==0,targetId:id,intent}
      const input=playerFrame(frame,{position:[0,1.64,0],rotation},{[side]:pose},id)
      for(const event of rig.update(input).events)seen.push(event.type)
    }
    if(!seen.includes(seed%3?'grab':'select')||!seen.includes(seed%5?'release':'cancel'))throw Error('Interaction lifecycle '+seen)
    let body={position:[0,.02,0],velocity:[0,0,0],inverseMass:1}
    const gravity=[0,.16,.38,1,2][seed%5]
    for(let i=0;i<32;i++)body=integrate(solve,body,gravity,0)
    if(!body.position.every(Number.isFinite)||body.position[1]<0||(!gravity&&body.position[1]!==.02)||(gravity&&body.position[1]>=.02))throw Error('Gravity')
    return {id,seed,events:seen,gravity,height:body.position[1],parts:test.parts.length}
  }finally{rig.dispose()}
}
