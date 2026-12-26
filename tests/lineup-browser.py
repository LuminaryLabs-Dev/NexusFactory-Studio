"""Browser coverage for family navigation, component links and subject selection."""
import json
import os
import sys
from playwright.sync_api import sync_playwright

url = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4173").rstrip("/") + "/"
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv("CHROMIUM"),
        args=["--enable-unsafe-swiftshader", "--use-angle=swiftshader"])
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    page.set_default_timeout(60000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))

    def check(name):
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), name
        if os.getenv("SHOTS"):
            page.screenshot(path=os.path.join(os.environ["SHOTS"], name + ".png"))

    def browse(family):
        page.goto(url + "?family=" + family)
        page.wait_for_selector('#catalog .choose')
        assert page.inner_text('#browse-title') == family

    def open_kit(kit):
        page.click('#catalog [data-id="' + kit + '"]')
        page.wait_for_selector('#lineup-active [data-kit="' + kit + '"]', state="attached")

    def ready(kit):
        page.wait_for_function("name=>document.querySelector('#forge-title').textContent===name",arg=kit)
        page.wait_for_selector('#forge-save-variant:enabled')

    try:
        browse("Furniture")
        assert page.locator('.family-group .family-option').count() == 39
        assert page.locator('#catalog .choose').count() == 65
        assert not page.is_visible('#show-more')
        page.fill('#find-family', 'kestrel')
        assert page.locator('.family-group button:visible').count() == 1
        page.fill('#find-family', '')
        page.fill('#search', 'armoire')
        open_kit("everyday-armoire")
        ready("Armoire")
        assert page.locator('#lineup-parts .lineup-item').count() == 3
        assert page.locator('#lineup-parts .step-link').count() == 1
        assert page.locator('#siblings .lineup-item').count() == 64
        page.click('#forge-save-variant')
        page.wait_for_selector('#lineup-versions summary')
        page.locator('#controls input').first.press('ArrowRight')
        width = page.locator('#controls input').first.input_value()
        check("armoire")
        page.click('#lineup-parts [data-kit="part-cabinet-body"]')
        page.wait_for_selector('#lineup-parent button')
        page.click('#lineup-parent button')
        ready("Armoire")
        assert page.locator('#controls input').first.input_value() == width
        page.click('.create-tools [data-page=discover]')
        assert page.input_value('#search') == "armoire"
        page.click('[data-family=Technology]')
        assert page.locator('#catalog .tile').count() == 20
        open_kit("factory-object-vehicle-kestrel-cockpit")
        page.wait_for_selector('#forge-save-variant:enabled')
        assert page.locator('#lineup-parts .lineup-item').count() == 17
        assert page.locator('#lineup-parts .nested').count() == 6
        assert page.locator('#lineup .lineup-item').count() == 20
        check("cockpit")
        print("Complete families, saved input, return path and nested cockpit parts passed")

        browse("Media")
        open_kit("factory-texture-coral")
        page.wait_for_selector('#forge-save-variant:enabled')
        page.click('[data-choice=brain]')
        assert page.locator('#controls select, #advanced-controls select').first.input_value() == "brain"
        assert page.locator('[data-choice=brain]').get_attribute('aria-current') == "true"
        page.click('#mix-duplicate')
        page.wait_for_selector('#mix-export:enabled')
        page.click('[data-choice=pillar]')
        assert page.locator('[data-param=species]').input_value() == "pillar"
        page.click('#mix-undo')
        assert page.locator('[data-choice=brain]').get_attribute('aria-current') == "true"
        page.click('#mix-home')
        page.wait_for_selector('[data-choice=brain]')
        page.set_viewport_size({"width": 390,"height": 844})
        page.click("#lineup-toggle")
        assert page.locator('#siblings .lineup-item:visible').count() == 5
        check("compact")
        page.click('#more-tools')
        page.click('#compact-tools button:has-text("How")')
        assert page.is_visible('#mix-inspect')
        page.click('#mix-inspect [data-close]')
        page.click('#family-link')
        check("media")
        page.click('#family-toggle')
        page.fill('#find-family','nature')
        check("picker")
        page.click('[data-family=Nature]')
        assert page.locator('#catalog .tile').count() == 6
        open_kit("atlas-design")
        page.wait_for_selector('#lineup-choices [data-choice="511"]', state="attached")
        assert page.locator('#lineup-choices [data-choice]').count() == 512
        page.fill('#lineup-choices input', 'solar hive')
        assert page.locator('#lineup-choices [data-choice]:visible').count() == 1
        page.click('[data-choice="511"]')
        page.wait_for_function("document.querySelector('.output p').textContent.startsWith('Validated')")
        assert json.loads(page.locator('.recipe-form textarea').input_value())['design'] == 511
        check("atlas")
        browse("Interactive")
        open_kit("xr-fixture")
        page.wait_for_selector('[data-choice="lever"]')
        assert page.locator('#lineup-choices [data-choice]').count() == 27
        page.click('[data-choice="door"]')
        page.wait_for_function("document.querySelector('.output p').textContent.startsWith('Validated')")
        assert json.loads(page.locator('.recipe-form textarea').input_value())['id'] == "door"
        check("fixture")
        print("Mobile family picker, coral, 512 Atlas designs and 27 fixtures passed")
        assert not errors, errors
    finally:
        browser.close()
