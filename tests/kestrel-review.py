"""Browser exercise with a previously generated Seed-Manifest.json. No full run."""
import argparse
import importlib.util
import json
import os
import shutil
import threading
from functools import partial
from pathlib import Path

from playwright.sync_api import sync_playwright

spec = importlib.util.spec_from_file_location('sheets', Path(__file__).resolve().parents[1] / 'scripts/kestrel-sheets.py')
sheets = importlib.util.module_from_spec(spec)
spec.loader.exec_module(sheets)

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('manifest', type=Path)
parser.add_argument('--staged', type=Path, help='Serve the built Pages artifact in isolation')
parser.add_argument('--out', type=Path, required=True)
args = parser.parse_args()
args.out.mkdir(exist_ok=True, parents=True)
proof = json.loads(args.manifest.read_text())
target = proof['seeds'][46]
handler = sheets.SimpleHTTPRequestHandler if args.staged else sheets.Modules
with sheets.ThreadingHTTPServer(('127.0.0.1', 0), partial(handler, directory=str(args.staged or sheets.ROOT))) as server:
    threading.Thread(target=server.serve_forever, daemon=True).start()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('BROWSER_PATH') or shutil.which('chromium'),
            args=['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--disable-dev-shm-usage'])
        page = browser.new_page(viewport={'width': 1440, 'height': 960})
        errors = []
        page.on('pageerror', lambda err: errors.append(str(err)))
        origin = f'http://127.0.0.1:{server.server_port}/'
        if args.staged:
            page.route('**/*', lambda route: route.continue_() if route.request.url.startswith(origin) else route.abort())
            page.on('requestfailed', lambda req: errors.append(req.url))
        page.goto(origin + ('' if args.staged else 'NexusFactory-Studio/') + 'src/kestrel.html')
        page.wait_for_function("document.querySelector('#status').textContent.includes('SHA-256')")
        assert page.locator('#library button').count() == 20
        if args.staged:
            assert page.locator('#source').inner_text().startswith('Kits · ')
        page.screenshot(path=args.out / 'inspector.png', full_page=True)
        page.locator('#file').set_input_files([args.manifest, args.manifest.with_name('Contact-Sheet-100.png')])
        page.wait_for_function("document.querySelector('#grid button') || document.querySelector('#status').dataset.error==='true'")
        assert page.locator('#grid button').count() == 100, page.locator('#status').inner_text()
        page.screenshot(path=args.out / 'sheet.png', full_page=True)
        page.locator('#grid button').nth(46).click()
        page.wait_for_function("hash=>document.querySelector('#status').textContent.includes(hash)", arg=target['sha256'][:16])
        assert 'Replay verified' in page.locator('#status').inner_text()
        assert page.locator('#seed').input_value() == str(target['seed'])
        page.screenshot(path=args.out / 'replay.png', full_page=True)
        page.click('#pin')
        page.click('#next')
        page.select_option('#lod', '1')
        page.click('#bounds')
        assert page.locator('#ref').is_visible()
        page.screenshot(path=args.out / 'compare.png', full_page=True)
        for mode in ('silhouette', 'wire', 'surface'):
            page.select_option('#mode', mode)
        page.click('#pin')
        page.click('#bounds')
        page.select_option('#lod', '0')
        page.locator('#library').get_by_text('Cockpit').click()
        page.select_option('#view', 'eye')
        page.screenshot(path=args.out / 'pilot.png', full_page=True)
        page.locator('#library').get_by_text('Fastener').click()
        page.click('#batch')
        page.wait_for_function("document.querySelector('progress').value>0")
        page.click('#batch')
        page.wait_for_function("document.querySelector('#status').textContent.includes('Cancelled')")
        assert page.locator('#png').is_disabled()
        proof['seeds'][0]['sha256'] = '0'*64
        page.locator('#file').set_input_files({'name':'broken.json','mimeType':'application/json','buffer':json.dumps(proof).encode()})
        page.wait_for_function("document.querySelector('#status').textContent.includes('mismatch')")
        assert page.locator('#title').inner_text() == 'Fastener'
        assert not errors, errors
        print('Verified seed', target['seed'], target['sha256'])
        print('Checked comparison, LOD, bounds, mode changes, pilot view, cancellation and rejected hash mismatch.')
        browser.close()
    server.shutdown()
