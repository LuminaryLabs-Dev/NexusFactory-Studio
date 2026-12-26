"""End-to-end Studio remix. Run against the staged release, with Playwright for Python."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import json,sys,os,struct

url=(sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:4173').rstrip('/')+'/'
out=os.getenv('SHOTS')
def capture(name):
    if out:
        page.screenshot(path=out+'/'+name+'.png')
def take(selector):
    with page.expect_download() as event:
        page.click(selector)
    return event.value.path().read_bytes()
def ready():
    page.wait_for_selector('#mix-export:enabled')
    assert 'Preview ready' in page.inner_text('#mix-status') or 'Passed' in page.inner_text('#mix-status')
def overflow():
    assert page.evaluate('document.body.scrollWidth<=innerWidth'), page.evaluate('document.body.scrollWidth')
def print_log(msg):
    if msg.type=='error':
        print('Console:',msg.text[:170],flush=True)
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--enable-unsafe-swiftshader','--use-angle=swiftshader'])
    page=browser.new_page(viewport={'width':1440,'height':938})
    errors=[]
    page.on('pageerror',lambda err: (errors.append(str(err)),print('JS error',err,flush=True)))
    page.on('console',print_log)
    page.set_default_timeout(30000)
    try:
        page.goto(url)
        page.wait_for_selector('#catalog .tile')
        assert page.inner_text('#results')=='1,177 found'
        page.wait_for_timeout(500)
        capture('home')
        page.click('[data-browse=models]')
        assert page.inner_text('#results')=='1,069 found'
        page.fill('#search','wooden dining chairs')
        page.click('#catalog .choose[data-id=everyday-dining-chair]')
        page.wait_for_selector('#forge-save-variant:enabled')
        page.click('#mix-how')
        assert 'slatted:4' in page.inner_text('#mix-inspect-body')
        page.click('#mix-inspect .mint')
        ready()
        assert page.locator('#mix-current canvas').count()==1
        print('Opened duplicate',page.url,flush=True)
        page.fill('#mix-name','Garden chair')
        page.locator('#mix-name').blur()
        page.select_option('#mix-support','Pedestal')
        page.select_option('[data-param=finish]','4')
        ready()
        page.click('#mix-compare')
        page.wait_for_selector('#mix-original canvas')
        assert 'pedestal@' in page.inner_text('#mix-diff')
        capture('compare')
        page.click('#mix-undo')
        assert page.input_value('[data-param=finish]')!='4'
        page.click('#mix-redo')
        page.click('[data-mix-tab=parts]')
        ready()
        capture('parts')
        page.click('#mix-check')
        page.wait_for_function("document.querySelector('#mix-status').textContent.startsWith('Passed')")
        print('Validation',page.inner_text('#mix-status'),flush=True)
        page.click('#mix-save')
        page.click('#mix-export')
        d=take('#mix-files button:first-child')
        doc=json.loads(d)
        assert doc['studio']['origin']['id']=='everyday-dining-chair' and doc['studio']['defaults']['params']['finish']==4
        assert doc['design']['forms'][0].startswith('pedestal@')
        page.click('#mix-export')
        glb=take('#mix-files button:has-text("GLB")')
        if out: Path(out+'/chair.glb').write_bytes(glb)
        length=struct.unpack_from('<I',glb,12)[0]
        tree=json.loads(glb[20:20+length])
        assert tree['nodes'][tree['scenes'][0]['nodes'][0]]['extras']['asset_id']==doc['id']
        print('Checked .nexus and GLB',len(d),len(glb),flush=True)
        page.click('#mix-review summary')
        page.fill('#mix-note','Replace the legs with a single support.')
        packet=take('#mix-evidence')
        assert json.loads(packet)['document']==doc
        assert page.locator('#mix-submit').get_attribute('href').startswith('https://github.com/LuminaryLabs-Dev/NexusFactory-Kits/issues/new?')
        if out:
            Path(out+'/review.json').write_bytes(packet)
        page.reload()
        ready()
        assert page.input_value('#mix-name')=='Garden chair'
        page.select_option('#mix-support','Trestle')
        ready()
        page.click('#mix-save')
        page.click('#mix-history summary')
        page.click('#mix-versions .mix-row:last-child button:first-of-type')
        ready()
        assert page.input_value('#mix-support')=='Pedestal'
        print('Restored',page.inner_text('#mix-sub'),flush=True)
        page.set_viewport_size({'width':390,'height':844})
        page.evaluate('scrollTo(0,0)')
        overflow()
        capture('phone')
        page.click('[data-mix-tab=parts]')
        page.select_option('[aria-label="Component to add"]','arms')
        page.click('button:has-text("Add component")')
        ready()
        assert page.locator('.mix-step').count()==4
        page.click('[aria-label="Move up step 4"]')
        page.click('[aria-label="Remove step 3"]')
        ready()
        overflow()
        page.click('#destinations [data-page=collection]')
        assert page.locator('.personal-tile').count()==1
        backup=take('#mix-backup')
        assert len(json.loads(backup)['factories'][0]['versions'])==2
        overflow()
        capture('collection')
        print('Backup ready',flush=True)
        page.set_input_files('#recipe-file',{'name':'original.nexus','mimeType':'application/json','buffer':d})
        ready()
        assert doc['id'] not in page.url.split('remix=')[-1]
        page.click('#destinations [data-page=collection]')
        page.wait_for_selector('.personal-tile:nth-child(2)')
        page.click('#destinations [data-page=progress]')
        assert 'Engineer · 1' in page.inner_text('#milestones')
        page.click('#destinations [data-page=discover]')
        overflow()
        page.click('[data-browse=all]')
        print('Restored imported factory',flush=True)
        page.fill('#search','cutting board')
        page.click('#catalog .quick-mix')
        ready()
        page.click('[data-mix-tab=parts]')
        page.locator('.mix-step summary').first.click()
        page.click('button:has-text("Make private copy")')
        ready()
        assert 'Private component' in page.inner_text('#mix-fields')
        print('Forked part',flush=True)
        page.click('[data-mix-tab=advanced]')
        editor=page.locator('#mix-fields textarea')
        v=json.loads(editor.input_value())
        v['studio']['defaults']['params']['finish']=3
        editor.fill(json.dumps(v))
        page.click('#mix-fields .mint')
        ready()
        assert json.loads(editor.input_value())['studio']['defaults']['params']['finish']==3
        page.click('#destinations [data-page=discover]')
        print('Document updated',flush=True)
        page.fill('#search','factory-texture-coral')
        page.click('#catalog .quick-mix')
        ready()
        page.click('#mix-export')
        assert take('#mix-files button:has-text("PNG")').startswith(b'\x89PNG')
        page.click('#destinations [data-page=discover]')
        print('PNG exported',flush=True)
        page.fill('#search','solar-system')
        page.click('#catalog .quick-mix')
        ready()
        page.click('#mix-export')
        assert json.loads(take('#mix-files button:has-text("JSON")'))
        assert not errors, errors
        print('Passed recovery, backup, component isolation, document editing, mobile and image and recipe exports',flush=True)
    except Exception:
        try:
            print('Status',page.locator('#mix-status').text_content(timeout=2000),page.locator('#feedback').text_content(timeout=2000),flush=True)
            capture('error')
        except Exception:
            print('Renderer unavailable')
        raise
    finally:
        browser.close()
