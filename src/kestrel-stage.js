// One lighting rig and framing policy for review, exports and automated sheets.
const VIEWS = {
  cockpit: {eye:[0,0,0], aim:[0,-.27,-1], fov:83},
  interior: {eye:[0,.45,2.8], aim:[0,-.35,-1], fov:81}
}

function softbox(T) {
  // Linear HDR panorama. Large soft banks give metal a readable reflected outline.
  const w=256, h=128, data=new Float32Array(w*h*4)
  for(let y=0; y<h; y++) for(let x=0; x<w; x++){
    const u=x/w, v=y/h, k=4*(x+y*w)
    const key = v>.55 && v<.84 && u>.48 && u<.72 ? 4.8 : 0
    const rim = v>.37 && v<.71 && u>.14 && u<.195 ? 5 : 0
    const strip = v>.3 && v<.58 && u>.81 && u<.85 ? 2.3 : 0
    const base = .055 + .21*v
    data.set([base+key+rim*.52+strip, base+key*.98+rim*.78+strip*.72,
      base*1.3+key*.91+rim+strip*.48,1],k)
  }
  const texture=new T.DataTexture(data,w,h,T.RGBAFormat,T.FloatType)
  texture.mapping=T.EquirectangularReflectionMapping
  texture.needsUpdate=true
  return texture
}

function backdrop(T) {
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=512
  const ctx=canvas.getContext('2d')
  const glow=ctx.createRadialGradient(220,192,26,256,256,370)
  glow.addColorStop(0,'#617486')
  glow.addColorStop(.65,'#354655')
  glow.addColorStop(1,'#18222e')
  ctx.fillStyle=glow
  ctx.fillRect(0,0,512,512)
  const texture=new T.CanvasTexture(canvas)
  texture.colorSpace=T.SRGBColorSpace
  return texture
}

function release(root) {
  const resources=new Set()
  root.traverse(node=>{
    if(node.geometry) resources.add(node.geometry)
    if(node.material) for(const material of [node.material].flat()){
      resources.add(material)
      for(const val of Object.values(material)) if(val?.isTexture) resources.add(val)
    }
  })
  for(const obj of resources) obj.dispose()
  root.removeFromParent()
}

export function stage(T,buildModel,canvas) {
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,preserveDrawingBuffer:true})
  renderer.toneMapping=T.ACESFilmicToneMapping
  renderer.toneMappingExposure=1.13
  const scene=new T.Scene()
  scene.environment=softbox(T)
  scene.environmentIntensity=.78
  scene.background=backdrop(T)
  const wire=new T.MeshBasicMaterial({color:0xbdefff,wireframe:true})
  const silhouette=new T.MeshBasicMaterial({color:0x0b111a,side:T.DoubleSide})
  const bank=(color,power,x,y,z)=>{
    const sun=new T.DirectionalLight(color,power)
    sun.position.set(x,y,z)
    scene.add(sun)
  }
  scene.add(new T.HemisphereLight(0xdfedff,0xb9b0a7,.84))
  bank(0xffedd3,2.12,-3,5,4)
  bank(0x8ccaff,2.8,3,2,-4)
  bank(0xd3ecff,.65,3,1,4)
  const camera=new T.PerspectiveCamera()
  const vector=(...v)=>new T.Vector3(...v)
  let group,box,center,size,outline,artifact,triangles
  function load(data) {
    if(group) release(group)
    if(outline) release(outline)
    artifact=data
    group=buildModel(T,data)
    scene.add(group)
    box=new T.Box3().setFromObject(group)
    center=box.getCenter(vector())
    size=box.getSize(vector())
    if(!Number.isFinite(size.length()) || !size.length()) throw Error('Invalid model bounds')
    triangles=0
    group.traverse(obj=>{
      if(obj.isMesh) triangles+=(obj.geometry.index || obj.geometry.attributes.position).count / 3
    })
    if(!triangles) throw Error('No mesh data')
    outline=new T.Box3Helper(box,0xffbe68)
    scene.add(outline)
    return {bounds:size.toArray(),triangles:Math.round(triangles)}
  }
  function draw({width=512,height=512,yaw=0,pitch=0,zoom=1,x=0,y=0,
                 mode='surface',bounds=false,view='studio'}={}) {
    if(!group) return
    if(renderer.getContext().isContextLost()) throw Error('WebGL context lost. Reload Studio.')
    if(width!==canvas.width || height!==canvas.height) renderer.setSize(width,height,false)
    scene.overrideMaterial=mode==='wire'?wire:mode==='silhouette'?silhouette:null
    outline.visible=bounds && !scene.overrideMaterial
    camera.aspect=width/height
    const scale=size.length()
    camera.near=Math.max(.00005,scale*(view==='eye'||view==='studio'&&VIEWS[artifact.id] ? .001 : .02))
    camera.far=scale*40
    const preset=view==='eye'?VIEWS.cockpit:view==='studio'?VIEWS[artifact.id]:null
    if(preset){
      camera.fov=preset.fov/zoom
      camera.position.set(...preset.eye).add(vector(x*scale,y*scale,0))
      const dir=vector(...preset.aim).sub(vector(...preset.eye))
      dir.applyEuler(new T.Euler(pitch,-yaw,0,'YXZ'))
      camera.lookAt(dir.add(camera.position))
    }else{
      camera.fov=32
      const angle=yaw+(artifact.id==='seat'?Math.PI:0)
      const rot=new T.Euler((artifact.id==='lighting'?.62:-.32)-pitch,.48+angle,0,'YXZ')
      const offset=vector(0,0,1).applyEuler(rot)
      // Fit projected bounds at the requested angle, including depth foreshortening.
      let distance=0
      const inv=new T.Quaternion().setFromEuler(rot).invert()
      for(const a of [-.5,.5]) for(const b of [-.5,.5]) for(const c of [-.5,.5]){
        const p=vector(a,b,c).multiply(size).applyQuaternion(inv)
        distance=Math.max(distance,p.z+Math.max(Math.abs(p.x)/camera.aspect,Math.abs(p.y))*4.1)
      }
      const target=center.clone().add(vector(x*scale,y*scale,0).applyEuler(rot))
      camera.position.copy(target).addScaledVector(offset,distance/zoom)
      camera.lookAt(target)
    }
    camera.updateProjectionMatrix()
    renderer.render(scene,camera)
  }
  return {canvas,load,draw,dispose(){
    if(group) release(group)
    if(outline) release(outline)
    scene.environment.dispose()
    scene.background.dispose()
    wire.dispose()
    silhouette.dispose()
    renderer.dispose()
  }}
}
