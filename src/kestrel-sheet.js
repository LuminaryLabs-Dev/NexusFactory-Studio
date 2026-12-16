export const inputs={value:.55,lod:0,wear:.3,gravity:1,reality:0}
export const tileSize=512

export function range(start,count=100){
  if(!Number.isInteger(start)||start<0||!Number.isInteger(count)||count<1||count>100||
      start+count-1>0xffffffff) throw Error('Enter a whole seed in the 32-bit range, allowing for all tiles.')
  return Array.from({length:count},(_,i)=>start+i)
}

export async function digest(artifact){
  const bytes=new TextEncoder().encode(JSON.stringify(artifact))
  return bytesDigest(bytes)
}

export async function bytesDigest(bytes){
  const hash=await crypto.subtle.digest('SHA-256',bytes)
  return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')
}

export async function replay(generate,manifest,index){
  if(manifest.schema!=='nexusfactory.studio/kestrel-sheet/1') throw Error('Open a Kestrel seed manifest.')
  const entry=manifest.seeds[index]
  if(!entry?.params || entry.seed!==manifest.start+index) throw Error('Missing or misplaced seed.')
  const artifact=generate(manifest.kitId,{...entry.params,seed:entry.seed})
  if(artifact.version!==manifest.version || await digest(artifact)!==entry.sha256)
    throw Error('Generator or recipe mismatch at seed '+entry.seed)
  return artifact
}

function tile(ctx,canvas,index,seed){
  const x=index%10*tileSize,y=Math.floor(index/10)*tileSize
  ctx.drawImage(canvas,x,y)
  ctx.lineWidth=4
  ctx.strokeStyle='#0e1922'
  ctx.strokeRect(x,y,tileSize,tileSize)
  ctx.font='bold 22px monospace'
  const label=String(seed).padStart(3,'0')
  ctx.fillStyle='#0e1922'
  ctx.fillRect(x+2,y+2,34+ctx.measureText(label).width,39)
  ctx.fillStyle='#6bdfc6'
  ctx.fillRect(x+12,y+14,4,16)
  ctx.fillStyle='#f0f4f7'
  ctx.fillText(label,x+25,y+30)
}

export async function sheet({id,start,count=100,params=inputs},generate,rig,progress,source){
  const seeds=range(start,count)
  const image=document.createElement('canvas')
  image.width=Math.min(count,10)*tileSize
  image.height=Math.ceil(count/10)*tileSize
  const context=image.getContext('2d',{alpha:false})
  const manifest={schema:'nexusfactory.studio/kestrel-sheet/1',source,kitId:id,inputs:params,
    start,tileSize,width:image.width,height:image.height,seeds:[]}
  for(const [i,seed] of seeds.entries()){
    const artifact=generate(id,{...params,seed})
    if(!i) manifest.version=artifact.version
    const hash=digest(artifact)
    const info=rig.load(artifact)
    rig.draw()
    tile(context,rig.canvas,i,seed)
    manifest.seeds.push({seed,params:artifact.params,sha256:await hash,parts:artifact.count,...info})
    await progress(i+1,image)
  }
  return {image,manifest}
}

export function download(blob,filename){
  const link=document.createElement('a')
  link.download=filename
  link.href=URL.createObjectURL(blob)
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}

export function encode(canvas){
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>{
    if(!blob) return reject(Error('The browser could not encode this image.'))
    resolve(blob)
  }))
}

export async function saveImage(canvas,name){
  download(await encode(canvas),name+'.png')
}
