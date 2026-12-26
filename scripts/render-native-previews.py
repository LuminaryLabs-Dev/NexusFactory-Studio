"""Render the missing native catalog art using Studio itself. Serve the pinned build locally first."""
import base64
import json
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1] / 'src' / 'thumbs'
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv('CHROMIUM'), args=['--enable-unsafe-swiftshader','--use-angle=swiftshader'])
    page = browser.new_page()
    page.goto(sys.argv[1] if len(sys.argv)>1 else 'http://localhost:4173/')
    page.wait_for_selector('#catalog .tile')
    page.on('console',lambda msg: print(msg.text[:130]) if msg.type == 'log' else None)
    result = page.evaluate("""async () => {
        const registry = await (await fetch('./library/registry.json')).json()
        const {Mesh3DViewer} = await import('./src/viewers/mesh-3d.js')
        const {decodeRgbaBase64} = await import('./src/viewers/image-2d.js')
        const {getDocument,executeDocument} = await import('./library/src/unified/index.js')
        const container=document.createElement('div')
        container.style='position:fixed;left:-9999px;width:360px;height:360px;'
        document.body.append(container)
        const view=new Mesh3DViewer(container,{externalClock:true})
        view.renderer.shadowMap.enabled=false
        const sheet=document.createElement('canvas'), index={}, size=224
        sheet.width=sheet.height=8*size
        const ctx=sheet.getContext('2d')
        let i=0
        for(const m of registry.kits.filter(m=>m.producer&&!m.id.startsWith('factory-environment-'))){
            const {artifact:a}=await executeDocument(getDocument(m.id),{seed:'42',params:{}})
            const x=i%8*size,y=Math.floor(i/8)*size
            if(a.image){
                const {width:w,height:h,rgbaBase64}=a.image
                const anim=a.metadata?.animation, sw=anim?.frameWidth??w, sh=anim?.frameHeight??h
                const image=document.createElement('canvas')
                image.width=w;image.height=h
                image.getContext('2d').putImageData(new ImageData(decodeRgbaBase64(rgbaBase64),w,h),0,0)
                const scale=size/Math.max(sw,sh), n=anim?Math.floor(anim.frameCount*.3):0
                ctx.imageSmoothingEnabled=false
                ctx.drawImage(image,(n*sw)%w,Math.floor(n*sw/w)*sh,sw,sh,x+(size-sw*scale)/2,y+(size-sh*scale)/2,sw*scale,sh*scale)
            }else{
                view.show(a);view.advance()
                ctx.imageSmoothingEnabled=true
                ctx.drawImage(view.renderer.domElement,x,y,size,size)
            }
            index[m.id]=i++
            console.log('Preview '+i+' '+m.displayName)
        }
        view.dispose()
        return {index, sheet:sheet.toDataURL('image/webp',.9).split(',')[1]}
    }""")
    assert len(result['index'])==39
    (root/'native.webp').write_bytes(base64.b64decode(result['sheet']))
    (root/'native.json').write_text(json.dumps(result['index'],indent=2)+'\n')
    browser.close()
