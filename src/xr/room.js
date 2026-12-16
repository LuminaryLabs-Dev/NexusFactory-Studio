import * as T from 'three'
import {buildModel} from 'kits/kestrel/view.js'
import {generateFixture} from 'kits/kestrel/fixtures.js'
import {ids,titles} from './trials.js'

export function actuate(root,joint,value) {
  for(const name of ['pressed-light','signal-lens']){
    const light=root.getObjectByName(name)
    if(!light)continue
    if(!light.userData.signal){
      light.material=light.material.clone()
      light.userData.signal=true
    }
    light.material.emissive.setHex(value?0x28ffd1:0x051c21)
    light.material.emissiveIntensity=value?2:.2
  }
  if(!joint.node)return
  const index=joint.axis.findIndex(n=>n!==0)
  const prop=['slider','spring'].includes(joint.type)?'position':'rotation'
  root.getObjectByName(joint.node)[prop]['xyz'[index]]=joint.axis[index]*(joint.min+(joint.max-joint.min)*value)
}

// Stations around a common floor origin. Project the same live state onto each prop.
export function room(scene,seed,eye){
  const ring=new T.Group(),entries={}
  scene.add(ring)
  for(const [i,id] of ids.entries()){
    const data=generateFixture(id,{seed,lod:1,value:0})
    const root=buildModel(T,data)
    const {center,size}=data.interaction.collider
    root.position.fromArray(center).negate()
    const station=new T.Group(),carrier=new T.Group()
    station.rotation.y=i*2*Math.PI/ids.length
    station.position.set(0,0,-2.85).applyQuaternion(station.quaternion)
    const base=id==='door'||id==='seat'?0:Math.max(.6,eye-.36-size[1]/2)
    carrier.position.y=base+size[1]/2
    carrier.add(root);station.add(carrier);ring.add(station)
    if(id==='seat')carrier.rotation.y=Math.PI
    if(id==='cell'){
      const socket=new T.Mesh(new T.TorusGeometry(.032,.008,8,36),new T.MeshBasicMaterial({color:0x73fed1}))
      socket.rotation.x=Math.PI/2;socket.position.y=base+.004;station.add(socket)
    }
    if(base>0){
      const pole=new T.Mesh(new T.CylinderGeometry(.155,.29,base,18),new T.MeshStandardMaterial({color:0x293947}))
      pole.position.y=base/2;station.add(pole)
      const disk=new T.Mesh(new T.CylinderGeometry(.39,.4,.045,32),new T.MeshStandardMaterial({color:0x769797}))
      disk.position.y=base-.024;station.add(disk)
    }
    const canvas=document.createElement('canvas')
    canvas.width=512;canvas.height=80
    const ctx=canvas.getContext('2d')
    ctx.fillStyle='#11292e';ctx.fillRect(0,0,512,80)
    ctx.fillStyle='#a2f7d4';ctx.font='bold 34px monospace';ctx.textAlign='center'
    ctx.fillText(String(i+1).padStart(2,'0')+'  '+titles[id].toUpperCase(),256,52)
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace
    const label=new T.Mesh(new T.PlaneGeometry(.98,.153),new T.MeshBasicMaterial({map}))
    label.position.set(0,Math.max(eye+.37,base+size[1]+.16),0)
    station.add(label)
    entries[id]={root,carrier,rest:carrier.position.y,joint:data.interaction.constraint,label}
  }
  function hit(ray) {
    let nearest
    for(const [id,item] of Object.entries(entries)){
      const h=ray.intersectObject(item.root,true)[0]
      if(h&&(!nearest||nearest.distance>h.distance))nearest={id,...h}
    }
    return nearest
  }
  function dispose(){
    ring.traverse(n=>{n.geometry?.dispose();n.material?.map?.dispose();n.material?.dispose()})
    ring.removeFromParent()
  }
  function contact(point){
    const box=new T.Box3()
    for(const [id,item] of Object.entries(entries)){
      if(point.distanceTo(item.carrier.getWorldPosition(new T.Vector3()))>1.25)continue
      if(box.setFromObject(item.root).distanceToPoint(point)<.015)return {id,point}
    }
  }
  return {ring,entries,hit,contact,dispose}
}
