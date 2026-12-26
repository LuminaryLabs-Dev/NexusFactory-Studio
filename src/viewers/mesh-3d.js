import * as THREE from "three";
import { createArtifactTextureCache } from "./artifact-texture.js";
import { createMeshGeometry } from "./mesh-geometry.js";
import { createMeshMaterial } from "./mesh-material.js";

export class Mesh3DViewer {
  constructor(container, {renderer = null, externalClock = false, width = 640, height = 480} = {}) {
    this.container = container;
    this.externalClock = externalClock;
    this.headless = !container;
    if(this.headless && !renderer)throw Error("Headless preview requires a real renderer provider");
    this.outputSize={width,height};
    this.disposed = false;
    this.frame = null;
    this.textureCache = null;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x071623);
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.01, 1000);
    this.renderer = renderer ?? new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: false });
    this.renderer.setPixelRatio?.(Math.min(globalThis.devicePixelRatio ?? 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    if ('useLegacyLights' in this.renderer) this.renderer.useLegacyLights = false;
    if(!this.headless)this.container.appendChild(this.renderer.domElement);
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.scene.add(new THREE.HemisphereLight(0xc9e6ff, 0x10202a, 1.55));
    this.key = new THREE.DirectionalLight(0xffffff, 3.2);
    this.key.position.set(5, 8, 7);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(2048, 2048);
    this.scene.add(this.key);
    this.fill = new THREE.DirectionalLight(0x76c8d8, 1.05);
    this.fill.position.set(-5, 2, 4);
    this.scene.add(this.fill);
    this.rim = new THREE.DirectionalLight(0x8fa8ff, 1.7);
    this.rim.position.set(-2, 5, -7);
    this.scene.add(this.rim);

    this.grid = new THREE.GridHelper(12, 24, 0x2a8ab1, 0x183a50);
    this.scene.add(this.grid);
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.ShadowMaterial({ color: 0x000000, opacity: 0.22 }));
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.receiveShadow = true;
    this.scene.add(this.floor);
    this.stage = new THREE.Group();
    this.stageBase = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.04, 0.12, 64), new THREE.MeshStandardMaterial({color:0x182e40,metalness:0.65,roughness:0.32}));
    this.stageBase.position.y = -0.06; this.stageBase.receiveShadow = true;
    this.stageRing = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.012, 8, 96), new THREE.MeshStandardMaterial({color:0x5bdefa,emissive:0x119ed2,emissiveIntensity:1.7,roughness:0.4}));
    this.stageRing.rotation.x = -Math.PI/2; this.stageRing.position.y = 0.002;
    this.stage.add(this.stageBase, this.stageRing);
    // Presentation-only forge dressing. Never enters the artifact's group or exported geometry.
    const steel=new THREE.MeshStandardMaterial({color:0x203f56,metalness:.78,roughness:.32});
    const rimMetal=new THREE.MeshStandardMaterial({color:0x142a3d,metalness:.65,roughness:.35});
    const cyan=new THREE.MeshStandardMaterial({color:0x71ecff,emissive:0x159edb,emissiveIntensity:2.2,roughness:.4});
    const amber=new THREE.MeshStandardMaterial({color:0xffc26b,emissive:0xf29125,emissiveIntensity:1.8,roughness:.35});
    const createPiece=(parent,geometry,material,x,y,z,angle=0)=>{const mesh=new THREE.Mesh(geometry,material);mesh.position.set(x,y,z);mesh.rotation.y=angle;mesh.receiveShadow=true;parent.add(mesh);return mesh;};
    for(let i=0;i<16;i++){const a=i*Math.PI/8,x=Math.cos(a),z=Math.sin(a);createPiece(this.stage,new THREE.BoxGeometry(.19,.105,.105),steel,x*.985,-.057,z*.985,Math.PI/2-a);createPiece(this.stage,new THREE.BoxGeometry(.135,.022,.018),i%4===0?amber:cyan,x*1.04,-.042,z*1.04,Math.PI/2-a);}
    this.arena=new THREE.Group();this.stage.add(this.arena);
    const deck=createPiece(this.arena,new THREE.CircleGeometry(3.6,80),rimMetal,0,-.128,0);deck.rotation.x=-Math.PI/2;
    for(const radius of [1.20,1.85,2.75]){const ring=createPiece(this.arena,new THREE.TorusGeometry(radius,.005,6,96),cyan,0,-.125,0);ring.rotation.x=-Math.PI/2;}
    for(let i=0;i<8;i++){const a=i*Math.PI/4,x=Math.cos(a)*3.25,z=Math.sin(a)*3.25;const tower=createPiece(this.arena,new THREE.BoxGeometry(.23,1.20,.28),steel,x,.47,z,-a);createPiece(this.arena,new THREE.BoxGeometry(.055,.65,.058),i%2?cyan:amber,x*.97,.53,z*.97,-a);}
    this.stage.visible=false; this.scene.add(this.stage);
    this.stageAllowed=true; this.stageEnabled=true; this.orbitMode="orbit"; this.wireframe=false; this.lighting=true; this.frameState=null;

    this.azimuth = Math.PI * 0.28;
    this.elevation = Math.PI * 0.19;
    this.distance = 8;
    this.target = new THREE.Vector3(0, 1, 0);
    this.drag = null;
    this.handlers = {};
    if(!this.headless){this.bindInput();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);}
    this.resize();
    if(!this.externalClock&&!this.headless)this.animate();
  }

  bindInput() {
    const canvas = this.renderer.domElement;
    this.handlers.pointerdown = (event) => { this.drag = { x: event.clientX, y: event.clientY, azimuth: this.azimuth, elevation: this.elevation, target: this.target.clone() }; canvas.setPointerCapture(event.pointerId); };
    this.handlers.pointermove = (event) => {
      if (!this.drag) return;
      if (this.orbitMode === "pan") {
        const factor = 2*this.distance*Math.tan(THREE.MathUtils.degToRad(this.camera.fov/2))/Math.max(1,(this.container?.clientHeight??this.outputSize.height));
        const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld,0);
        const up = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld,1);
        this.target.copy(this.drag.target).addScaledVector(right,-(event.clientX-this.drag.x)*factor).addScaledVector(up,(event.clientY-this.drag.y)*factor); return;
      }
      this.azimuth = this.drag.azimuth - (event.clientX - this.drag.x) * 0.008;
      this.elevation = Math.max(-1.25, Math.min(1.25, this.drag.elevation + (event.clientY - this.drag.y) * 0.008));
    };
    this.handlers.pointerup = () => { this.drag = null; };
    this.handlers.wheel = (event) => { event.preventDefault(); this.distance = Math.max(Math.min(1.5,(this.frameState?.distance??8)/3), Math.min(40, this.distance * Math.exp(event.deltaY * 0.001))); };
    canvas.addEventListener("pointerdown", this.handlers.pointerdown);
    canvas.addEventListener("pointermove", this.handlers.pointermove);
    canvas.addEventListener("pointerup", this.handlers.pointerup);
    canvas.addEventListener("pointercancel", this.handlers.pointerup);
    canvas.addEventListener("wheel", this.handlers.wheel, { passive: false });
  }

  resize() {
    if (this.disposed) return;
    const width = Math.max(1, (this.container?.clientWidth??this.outputSize.width));
    const height = Math.max(1, (this.container?.clientHeight??this.outputSize.height));
    this.renderer.setSize?.(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  clear() {
    for (const child of [...this.group.children]) {
      child.geometry?.dispose?.();
      child.material?.dispose?.();
      this.group.remove(child);
    }
    this.textureCache?.dispose?.();
    this.textureCache = null;
  }

  show(artifact) {
    if (this.disposed) throw new Error("Cannot show an artifact on a disposed Mesh3DViewer.");
    this.clear();
    const palette = artifact.materials ?? {};
    this.textureCache = createArtifactTextureCache(THREE, artifact);
    for (const source of artifact.meshes ?? []) {
      const materialSource = palette[source.material] ?? {};
      const geometry = createMeshGeometry(THREE, source, materialSource);
      const material = createMeshMaterial(THREE, { ...materialSource, vertexColors: !!geometry.getAttribute("color") || materialSource.vertexColors === true, doubleSided: source.doubleSided ?? materialSource.doubleSided }, this.textureCache);
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = source.id;
      mesh.castShadow = material.transparent !== true;
      mesh.receiveShadow = true;
      this.group.add(mesh);
    }
    const hints = artifact.metadata?.renderHints ?? {};
    this.scene.background = new THREE.Color(hints.background ?? 0x071623);
    this.grid.visible = hints.showGrid !== false;
    this.floor.visible = hints.showGround !== false;
    this.stageAllowed = hints.showGround !== false && hints.showGrid !== false && !hints.background;
    this.stage.visible = false;
    const box = new THREE.Box3().setFromObject(this.group);
    if (!box.isEmpty()) {
      box.getCenter(this.target);
      const sphere = box.getBoundingSphere(new THREE.Sphere());
      const framing = Number(hints.camera?.framing ?? 1);
      this.distance = Math.max(artifact.metadata?.producer ? 0.035 : 2.5, sphere.radius * 2.7 * (Number.isFinite(framing) ? framing : 1));
      const size=box.getSize(new THREE.Vector3()), center=box.getCenter(new THREE.Vector3());
      const radius=Math.max(artifact.metadata?.producer ? 0.005 : 0.15, Math.hypot(size.x,size.z)*0.59);
      const top=box.min.y-Math.max(0.005,sphere.radius*0.005);
      this.stage.position.set(center.x,top,center.z); this.stage.scale.setScalar(radius);
      this.stage.visible=this.stageAllowed&&this.stageEnabled;
      this.floor.position.y=top-(this.stage.visible?radius*0.12:0);
      this.grid.position.y=this.floor.position.y+0.002;
    }
    if (Number.isFinite(hints.camera?.azimuth)) this.azimuth = hints.camera.azimuth;
    if (Number.isFinite(hints.camera?.elevation)) this.elevation = hints.camera.elevation;
    this.frameState={target:this.target.clone(),distance:this.distance,azimuth:this.azimuth,elevation:this.elevation};
    this.interior = null;
    if(Array.isArray(artifact.metadata?.entrance)&&artifact.metadata.entrance.length===3&&artifact.metadata.forward==="-Z"&&Number.isFinite(artifact.metadata?.dimensions?.height)){
      const [x,y,z]=artifact.metadata.entrance;this.interior={position:new THREE.Vector3(x,y+Math.min(1.65,artifact.metadata.dimensions.height*.6),z+.12),target:new THREE.Vector3(x,y+Math.min(1.65,artifact.metadata.dimensions.height*.6),z-4)};
    }
    this.interiorMode=false;this.applyWireframe();
  }

  applyWireframe() { for(const mesh of this.group.children) if(mesh.material && "wireframe" in mesh.material) mesh.material.wireframe=this.wireframe; }
  viewState() { return {orbit:this.orbitMode==="orbit",pan:this.orbitMode==="pan",grid:this.grid.visible,wireframe:this.wireframe,stage:this.stage.visible,lighting:this.lighting,interior:!!this.interiorMode}; }
  viewCommand(command) {
    if (command==="orbit"||command==="pan") this.orbitMode=command;
    else if(command==="zoomIn"||command==="zoomOut") this.distance=Math.max(0.05,Math.min(10000,this.distance*(command==="zoomIn"?0.85:1.18)));
    else if(command==="interior"&&this.interior){this.interiorMode=!this.interiorMode;}
    else if(command==="frame"&&this.frameState){this.interiorMode=false;this.target.copy(this.frameState.target);this.distance=this.frameState.distance;this.azimuth=this.frameState.azimuth;this.elevation=this.frameState.elevation;}
    else if(command==="grid") this.grid.visible=!this.grid.visible;
    else if(command==="wireframe"){this.wireframe=!this.wireframe;this.applyWireframe();}
    else if(command==="stage"&&this.stageAllowed){this.stageEnabled=!this.stageEnabled;this.stage.visible=this.stageEnabled;this.floor.position.y=this.stage.position.y-(this.stage.visible?this.stage.scale.y*0.12:0);this.grid.position.y=this.floor.position.y+0.002;}
    else if(command==="lighting"){this.lighting=!this.lighting;this.fill.visible=this.lighting;this.rim.visible=this.lighting;}
    return this.viewState()[command];
  }

  snapshot(type = "image/png") {
    if (this.disposed) return Promise.reject(new Error("Cannot snapshot a disposed Mesh3DViewer."));
    this.updateCamera();
    this.renderer.render(this.scene, this.camera);
    return new Promise((resolve, reject) => this.renderer.domElement.toBlob((blob) => blob ? resolve(blob) : reject(new Error("3D snapshot failed.")), type));
  }

  updateCamera() {
    if(this.interiorMode&&this.interior){this.camera.position.copy(this.interior.position);this.camera.lookAt(this.interior.target);this.camera.updateMatrixWorld();return;}
    const cos = Math.cos(this.elevation);
    this.camera.position.set(
      this.target.x + Math.sin(this.azimuth) * cos * this.distance,
      this.target.y + Math.sin(this.elevation) * this.distance,
      this.target.z + Math.cos(this.azimuth) * cos * this.distance
    );
    this.camera.lookAt(this.target);
    this.camera.updateMatrixWorld();
  }
  animate() {
    if (this.disposed) return;
    this.frame = requestAnimationFrame(() => this.animate());
    this.advance();
  }
  advance(){if(this.disposed||this.headless)return;this.updateCamera();this.renderer.render(this.scene,this.camera);}

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    if (this.frame !== null) cancelAnimationFrame(this.frame);
    this.resizeObserver?.disconnect();
    const canvas = this.renderer.domElement;
    if(!this.headless){
    canvas.removeEventListener("pointerdown", this.handlers.pointerdown);
    canvas.removeEventListener("pointermove", this.handlers.pointermove);
    canvas.removeEventListener("pointerup", this.handlers.pointerup);
    canvas.removeEventListener("pointercancel", this.handlers.pointerup);
    canvas.removeEventListener("wheel", this.handlers.wheel);}
    this.clear();
    const stageMaterials=new Set(); this.stage.traverse(child=>{child.geometry?.dispose();if(child.material)stageMaterials.add(child.material);});for(const material of stageMaterials)material.dispose();
    this.floor.geometry.dispose();
    this.floor.material.dispose();
    this.grid.geometry?.dispose?.();
    this.grid.material?.dispose?.();
    if(!this.headless){this.renderer.dispose();
    this.renderer.forceContextLoss?.();
    canvas.remove();}
  }
}
