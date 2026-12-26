"""Compare review files from the staged browser host against its installed Kits peer."""
from pathlib import Path
import json
import os
import subprocess
import sys
import tempfile
from playwright.sync_api import sync_playwright

root=(sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:4173').rstrip('/')+'/'
with tempfile.TemporaryDirectory() as scratch:
    path=Path(scratch)/'packets.ndjson'
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--enable-unsafe-swiftshader','--use-angle=swiftshader'])
        page=browser.new_page()
        page.goto(root)
        page.wait_for_selector('#catalog .choose')
        ids=page.evaluate("""async () => {
          window.sdk=await import('./library/remix/index.js')
          const r=await (await fetch('./library/registry.json')).json()
          return [...r.kits,...r.recipes].filter(m=>m.runtime!=='node').map(m=>m.id)
        }""")
        with path.open('w') as packets:
            for i in range(0,len(ids),8):
                result=page.evaluate("""async list => {
                  const out=[]
                  for(const id of list) {
                    const doc=sdk.duplicate(id,{seed:'42'})
                    const d=doc.design?doc:sdk.edit(doc,{seed:'45'})
                    out.push(await sdk.review(d,'Check browser export'))
                  }
                  return out
                }""",ids[i:i+8])
                for row in result:
                    packets.write(json.dumps(row)+'\n')
        browser.close()
    subprocess.run(['node','--input-type=module','-e',"""
        import {readFile} from 'node:fs/promises'
        import {checkReview} from '@luminarylabs/nexusfactory-kits/remix'
        const rows=(await readFile(process.argv[1],'utf8')).trim().split('\\n')
        for(const r of rows)await checkReview(JSON.parse(r))
        if(rows.length!==Number(process.argv[2]))throw Error('Missing packets')
        console.log('Verified browser review files',rows.length)
    """,str(path),str(len(ids))],check=True)
