"""Release smoke checks. Run with Playwright for Python against a trusted Studio build."""
import os
import json
import sys
from urllib.parse import urljoin
from playwright.sync_api import sync_playwright

root = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4173").rstrip("/") + "/"
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv("CHROMIUM"), args=["--enable-unsafe-swiftshader", "--use-angle=swiftshader"])
    page = browser.new_page(viewport={"width": 1366, "height": 850})
    page.set_default_timeout(60000)
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.goto(root)
    page.wait_for_selector("#catalog .choose")
    metrics = page.evaluate("""async () => {
      const startup=performance.now(),input=document.getElementById('search')
      const queries=['camera','tree','kestrel','dust','component','coral','lamp','world','kit','chair','solar','guitar','xr','atlas','clock','chair','lamp','chair','station','']
      const times=[]
      for(const query of queries){
        input.value=query
        const start=performance.now()
        input.dispatchEvent(new Event('input',{bubbles:true}))
        document.querySelector('#catalog').getBoundingClientRect()
        times.push(performance.now()-start)
        await new Promise(resolve=>requestAnimationFrame(resolve))
      }
      return {startupMs:Math.round(startup),medianSearchMs:times.sort((a,b)=>a-b)[9],maxSearchMs:times[19],jsHeapBytes:performance.memory?.usedJSHeapSize}
    }""")
    print("Local measurements", json.dumps(metrics), flush=True)
    assert page.locator("#destinations button").count() == 4
    assert page.locator("#links a").count() == 8
    page.fill("#search","dining chair")
    page.click("#catalog [data-id=everyday-dining-chair]")
    page.wait_for_selector("#forge-save-variant:enabled")
    page.click("#forge-save-variant")
    page.click("#favorite")
    with page.expect_download() as dl:
        page.click("#export")
    with open(dl.value.path(), "rb") as artifact:
        assert artifact.read(4) == b"glTF"
    page.click("#destinations [data-page=collection]")
    page.reload()
    page.wait_for_selector("#saved .tile")
    assert page.locator("#saved .tile").count() == 3
    page.click("#destinations [data-page=progress]")
    assert "1 / 1177" in page.locator("#progress").inner_text()
    page.set_viewport_size({"width":390,"height":844})
    page.click("#destinations [data-page=discover]")
    assert page.evaluate("document.body.scrollWidth <= innerWidth")
    page.click("#launch")
    page.wait_for_selector("#forge-save-variant:enabled")
    assert page.evaluate("document.body.scrollWidth <= innerWidth")
    page.close()
    checks = {
        "src/sequence.html": "document.querySelector('#actions button')",
        "environments/#shrine": "document.querySelector('#glb')?.disabled === false",
        "src/production.html": "document.querySelector('canvas')?.width>360 && document.querySelectorAll('option').length>=6",
        "src/solar.html": "document.querySelector('canvas')?.width>500 && document.querySelectorAll('option').length>=8",
        "src/workspace.html": "document.querySelector('#count')?.textContent.includes('available')",
        "src/kestrel.html": "document.querySelectorAll('#library button').length>=20",
        "src/xr/lab.html": "document.querySelectorAll('#list button').length>=15",
        "src/atlas.html": "document.querySelector('canvas')?.width>500 && !document.querySelector('#status').innerText.includes('Building the universe')"
    }
    for path, check in checks.items():
        page = browser.new_page(viewport={"width":1280, "height":800})
        page.on("pageerror", lambda exc: errors.append(str(exc)))
        page.set_default_timeout(90000)
        page.goto(urljoin(root,path),wait_until="domcontentloaded")
        page.wait_for_function("()=>"+check)
        if path.endswith("sequence.html"):
            page.click("#actions button")
            page.wait_for_function("()=>document.querySelector('#trace').textContent.includes('Replay verified')")
        if path.endswith("workspace.html"):
            page.locator("#tabs button").nth(1).click()
            assert page.locator("#tabs button").nth(1).get_attribute("aria-current")=="true"
        print("Passed",path,flush=True)
        page.close()
    assert not errors, errors
    browser.close()
