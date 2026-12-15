from playwright.sync_api import sync_playwright
from pathlib import Path
import os
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv("BROWSER_PATH"),args=["--enable-unsafe-swiftshader","--use-angle=swiftshader"])
 p=b.new_page(viewport={"width":1050,"height":790})
 errors=[]
 p.on("pageerror",lambda e:errors.append(str(e)))
 p.goto(Path("src/atlas.html").resolve().as_uri())
 p.wait_for_function("document.querySelector('#name').textContent!=='Preparing atlas'")
 p.locator("summary").click()
 for i in range(4):
  p.locator("#think").click()
  p.wait_for_function("!document.querySelector('#think').disabled")
 print(p.locator("#actors").inner_text())
 assert "guard" in p.locator("#actors").inner_text()
 p.locator("#permit").check();p.locator("#think").click()
 p.wait_for_function("document.querySelector('#actors').textContent.includes('allow')")
 p.screenshot(path="../behavior.png")
 p.locator("#forget").click()
 assert "Step to compare" in p.locator("#actors").inner_text()
 assert not errors,errors
 print("PASS")
 b.close()
