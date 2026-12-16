"""Render the Studio sheet workflow locally. Requires Chromium and Python Playwright."""
import argparse
import asyncio
import hashlib
import json
import re
import os
import shutil
import struct
import threading
import time
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parents[2]


class Modules(SimpleHTTPRequestHandler):
    def do_GET(self):
        path = Path(self.translate_path(self.path)).resolve()
        if (path.is_file() and path.suffix in ('.js', '.html', '.css', '.json', '.mjs')
                and any(path.is_relative_to(ROOT / directory) for directory in (
                    'NexusFactory-Studio/src', 'NexusFactory-Kits/src',
                    'A-Ghost-Above/node_modules/three/build'))):
            return super().do_GET()
        self.send_error(404)

    def log_message(self, *args):
        pass


async def render(args, url):
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(executable_path=os.environ.get('BROWSER_PATH') or shutil.which('chromium'),
            args=['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--disable-dev-shm-usage'])

        async def new_page():
            page = await browser.new_page()
            page.on('pageerror', lambda error: print('Studio error:', error, flush=True))
            await page.goto(url)
            await page.wait_for_function('window.kestrel || window.loadError', timeout=60000)
            error = await page.evaluate('window.loadError')
            if error:
                raise RuntimeError(error)
            return page

        first = await new_page()
        ids = await first.evaluate('kestrel.ids')
        queue = asyncio.Queue()
        for kit in (args.kits.split(',') if args.kits else ids):
            if kit not in ids or not re.fullmatch(r'[\w-]+', kit):
                raise ValueError(f'Unknown kit {kit}. Available: {ids}')
            queue.put_nowait(kit)

        async def worker(page):
            while not queue.empty():
                kit = queue.get_nowait()
                directory = args.out / kit / 'Evidence' / args.pass_name
                directory.mkdir(exist_ok=True, parents=True)
                prefix = 'Smoke' if args.smoke else 'Contact-Sheet-100'
                png = directory / (prefix + '.png')
                manifest = directory / ('Smoke.json' if args.smoke else 'Seed-Manifest.json')
                if not args.replace and (png.exists() or manifest.exists()):
                    raise FileExistsError(f'Check prior results at {directory} before using --replace')
                start = time.monotonic()
                print(f'{kit} starting', flush=True)
                data = await page.evaluate('opts => kestrel.generate(opts)', {
                    'id': kit, 'start': args.start, 'count': args.smoke or 100})
                entries = data['seeds']
                assert [row['seed'] for row in entries] == list(range(args.start, args.start + (args.smoke or 100)))
                async with page.expect_download(timeout=120000) as event:
                    await page.evaluate('kestrel.download()')
                download = await event.value
                await download.save_as(png)
                raw = png.read_bytes()
                assert raw[:8] == b'\x89PNG\r\n\x1a\n'
                assert struct.unpack('>II', raw[16:24]) == (data['width'], data['height'])
                data['imageSHA256'] = hashlib.sha256(raw).hexdigest()
                manifest.write_text(json.dumps(data, indent=2) + '\n')
                print(f'{kit} {len(entries)} seeds in {time.monotonic() - start:.2f}s  {png}', flush=True)

        pages = [first]
        for _ in range(1, min(queue.qsize(), args.workers)):
            pages.append(await new_page())
        await asyncio.gather(*(worker(page) for page in pages))
        await browser.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out', type=Path, required=True)
    parser.add_argument('--pass-name', required=True)
    parser.add_argument('--start', type=int, default=1)
    parser.add_argument('--workers', type=int, choices=range(1, 5), default=1)
    parser.add_argument('--kits', help='Comma-separated kit IDs, defaults to all')
    parser.add_argument('--smoke', type=int, choices=range(1, 10), help='Short non-acceptance test')
    parser.add_argument('--replace', action='store_true', help='Replace a reviewed existing run')
    options = parser.parse_args()
    if not re.fullmatch(r'[\w-]+', options.pass_name):
        parser.error('--pass-name must be a single folder name')
    with ThreadingHTTPServer(('127.0.0.1', 0), partial(Modules, directory=str(ROOT))) as server:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            asyncio.run(render(options,
                f'http://127.0.0.1:{server.server_port}/NexusFactory-Studio/src/kestrel.html?batch=1'))
        finally:
            server.shutdown()
