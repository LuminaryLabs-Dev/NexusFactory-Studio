import pathlib,os
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('BROWSER_PATH','/tmp/chromium'),args=['--no-sandbox'])
 p=b.new_page()
 p.goto(pathlib.Path('src/sequence.html').resolve().as_uri())
 p.locator('#file').set_input_files('../A-Ghost-Above/content/threadwater.nexus')
 p.get_by_text('Pull the yellow loop').click()
 p.get_by_text('Replay verified',exact=False).wait_for()
 p.locator('#line').fill('A folded note rests on the seat.')
 p.locator('#apply').click()
 with p.expect_download() as down:p.locator('#save').click()
 p.reload();p.locator('#file').set_input_files(down.value.path())
 p.locator('#speech').get_by_text('A folded note rests on the seat.').wait_for()
 p.locator('#file').set_input_files({'name':'bad.nexus','mimeType':'application/json','buffer':b'{}'})
 p.get_by_text('Rejected',exact=False).wait_for()
 assert p.locator('#speech').inner_text().startswith('A folded')
 print('PASS imported, rehearsed, replayed, edited, downloaded, reopened and retained on invalid input')
 b.close()
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.getenv('BROWSER_PATH','/tmp/chromium'),args=['--no-sandbox'])
 p=browser.new_page()
 p.goto(pathlib.Path('src/sequence.html').resolve().as_uri())
 p.locator('#file').set_input_files('../A-Ghost-Above/content/threadwater.nexus')
 for label in ['Pull the yellow loop','Heat the glass','Lift out the hammer','Call for help','Mark Threadwater','Dry the sail','Bring the pencil','Lift the nest to safety','Lend a charge cell','Tie the lace to the handle','Hold the crossing ring','Fit the hinges','Send a pump belt']:
  p.get_by_role('button',name=label,exact=True).click()
 p.get_by_role('button',name='Flood the market',exact=True).wait_for()
 assert p.get_by_role('button',name='Time both sluices with the wheel',exact=True).count()==0
 print('PASS rehearsal excludes the unavailable wheel branch')
 browser.close()
