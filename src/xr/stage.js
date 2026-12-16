import {actuate} from './room.js'
import * as T from 'three'
import {buildModel} from 'kits/kestrel/view.js'
import {generateFixture} from 'kits/kestrel/fixtures.js'

function release(root){
  const resources=new Set()
  root.traverse(n=>{
    if(n.geometry)resources.add(n.geometry)
    if(n.material){resources.add(n.material);if(n.material.map)resources.add(n.material.map)}
  })
  for(const r of resources)r.dispose()
  root.removeFromParent()
}

export function stage(canvas) {
  const renderer=new T.WebGLRenderer({canvas,antialias:true})
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.65))
  renderer.xr.enabled=true
  renderer.toneMapping=T.ACESFilmicToneMapping
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(42,1,.005,65)
  scene.background=new T.Color(0x172935)
  scene.fog=new T.FogExp2(0x132432,.16)
  const make=(parent,geometry,color,x,y,z,lit=true)=>{
    const m=new T.Mesh(geometry,lit?new T.MeshStandardMaterial({color,metalness:.26,roughness:.62}):new T.MeshBasicMaterial({color,toneMapped:false}))
    m.position.set(x,y,z);parent.add(m);return m
  }
  const box=(parent,w,h,d,...args)=>make(parent,new T.BoxGeometry(w,h,d),...args)
  const bank=(color,power,x,y,z)=>{
    const light=new T.DirectionalLight(color,power)
    light.position.set(x,y,z);scene.add(light)
  }
  scene.add(new T.HemisphereLight(0xdceeff,0xc8a081,1.26))
  bank(0xffedd1,2.7,-3,5,3); bank(0x99dbff,3.6,3,3,-4); bank(0xb7f7ec,.52,4,1,3)
  // Equipment bay, datum strips, gridded deck.
  for(let i=0;i<24;i++){
    const panel=new T.Group()
    panel.rotation.y=i*Math.PI/12;scene.add(panel)
    box(panel,1.15,5,.095,0x203644,0,2,-4.5)
    for(const y of [.25,.44,2.72,3.98])box(panel,1.13,.04,.15,0x0c1c27,0,y,-4.47)
    box(panel,1.05,.045,.05,0x96d4d2,0,2.78,-4.41,false)
    if(i%2===0)box(panel,.035,2.1,.08,0x3c6775,-.49,1.59,-4.4,false)
    for(let j=0;j<7;j++)box(panel,.55,.045,.13,0x0a161c,0,1.85+j*.083,-4.46)
  }
  box(scene,13,.04,13,0x12202a,0,-.022,0)
  scene.add(new T.GridHelper(10,40,0x43717a,0x274453))
  const platform=new T.Group();scene.add(platform)
  const mount=new T.Group();platform.add(mount)
  const disk=(r,h,y,color)=>make(mount,new T.CylinderGeometry(r,r,h,80),color,0,y,0)
  disk(.7,.18,-.1,0x1a2f37)
  disk(.68,.012,-.009,0x304a58)
  for(let i=0;i<60;i++){
    const a=i*Math.PI/30
    box(mount,i%5?.004:.01,.005,i%5?.026:.06,i%5?0x70919d:0xf1c38d,.59*Math.sin(a),0,.59*Math.cos(a),false).rotation.y=a
  }
  const rim=make(mount,new T.TorusGeometry(.654,.005,6,90),0x6be3cf,0,0,0,false)
  rim.rotation.x=Math.PI/2
  const carrier=new T.Group();platform.add(carrier)
  const socket=make(platform,new T.TorusGeometry(.033,.008,8,36),0x82f9d6,0,0,0,false)
  socket.rotation.x=Math.PI/2
  let root,anchors,outline,id,aim,extent,joint
  function load(key,number,eye) {
    id=key
    if(root)release(root)
    const fixture=generateFixture(id,{seed:number,value:0})
    root=buildModel(T,fixture)
    const bounds=new T.Box3().setFromObject(root)
    const dims=bounds.getSize(new T.Vector3())
    extent=Math.max(...dims.toArray())
    root.position.copy(bounds.getCenter(new T.Vector3())).negate()
    carrier.add(root)
    joint=fixture.interaction.constraint

    const loose=joint.type==='free'
    aim=Math.max(dims.y*.5+.05,eye-.27)
    mount.scale.setScalar(Math.max(loose?.46:.14,extent*1.05))
    mount.position.y=aim-dims.y*.5-(loose?.26:extent*.18)
    carrier.position.set(0,aim,0)
    socket.visible=id==='cell'
    socket.position.y=mount.position.y+.004
    platform.position.set(0,0,-Math.max(.52,dims.z*.5+.42))
    const {collider}=fixture.interaction
    const c=new T.Vector3().fromArray(collider.center)
    outline=new T.Box3Helper(new T.Box3().setFromCenterAndSize(c,new T.Vector3().fromArray(collider.size)),0xffbd5a)
    root.add(outline)
    anchors=new T.Group();root.add(anchors)
    for(const a of fixture.interaction.anchors){
      const dot=make(anchors,new T.SphereGeometry(extent*.025),0x58ffe5,...a.position,false)
      dot.material.depthTest=false;dot.renderOrder=10
    }
    return {fixture,initial:carrier.position.toArray(),bottom:mount.position.y+dims.y*.5,extent,loose}
  }
  function update({yaw,pitch,zoom,rotation,stroke,drawBounds,drawAnchors,point,base}){
    outline.visible=drawBounds;anchors.visible=drawAnchors
    platform.position.x=base
    carrier.position.fromArray(point)
    carrier.rotation.y=rotation
    if(id==='seat')carrier.rotation.y+=Math.PI
    actuate(root,joint,stroke)
    rim.material.color.set(stroke>.5?0xffb762:0x6be3cf)
    if(!renderer.xr.isPresenting){
      const width=canvas.clientWidth,h=canvas.clientHeight
      if(canvas.width!==Math.floor(width*renderer.getPixelRatio())||canvas.height!==Math.floor(h*renderer.getPixelRatio()))renderer.setSize(width,h,false)
      camera.aspect=width/h
      camera.updateProjectionMatrix()
      const size=Math.max(extent,joint.type==='free'?.48:0)
      const distance=size*2.46/(zoom*Math.min(1,camera.aspect))
      const center=platform.position.clone()
      center.y=aim-(joint.type==='free'?.13:0)
      center.x=0
      camera.position.setFromSphericalCoords(distance,Math.PI/2-pitch,yaw).add(center)
      camera.lookAt(center)
    }
    scene.updateMatrixWorld()
    camera.updateMatrixWorld()
  }
  function hit(ray) {
    return ray.intersectObject(root,true).find(h=>h.object.isMesh&&h.object.parent!==anchors)?.point
  }
  return {renderer,camera,scene,load,update,hit,platform,carrier}
}
