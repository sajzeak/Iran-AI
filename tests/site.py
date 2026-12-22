from playwright.sync_api import sync_playwright
import json
import shutil
import tempfile
from pathlib import Path
from threading import Thread
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from functools import partial


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


d = json.load(open("data.json"))
ids = {x["id"] for x in d["items"]}
assert (
    len(ids) == len(d["items"]) == 25
    and len(d["questions"]) == 12
    and len(d["stages"]) == 7
)
assert all(q["id"] in ids for q in d["questions"]) and set(d["related"]) <= ids
assert {x["stage"] for x in d["items"]} == set(range(1, 8))
with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
    root = Path(tmp) / "Iran-AI"
    root.mkdir()
    for file in ["index.html", "app.js", "data.json", "style.css"]:
        shutil.copy(file, root)
    for directory in ["icons", "fonts"]:
        shutil.copytree(directory, root / directory)
    server = ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=tmp))
    Thread(target=server.serve_forever, daemon=True).start()

    b = pw.chromium.launch(executable_path=shutil.which("chromium"))
    p = b.new_page()
    p.set_default_timeout(3000)
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.on("response", lambda r: errors.append(r.url) if r.status >= 400 else None)
    url = f"http://127.0.0.1:{server.server_port}/Iran-AI/"
    for width in [1440, 768, 360]:
        p.set_viewport_size(dict(width=width, height=950))
        p.goto(url)
        p.wait_for_selector("#groups button")
        assert "نسخهٔ ۱" in p.inner_text(".version")
        p.click("#index summary")
        assert p.locator(".directory a").count() == 25
        p.click('.directory a[href="#C1"]')
        assert d["items"][6]["why"] in p.inner_text("#C1")
        p.click("#topic")
        p.evaluate("document.fonts.ready")

        def layout():
            assert p.evaluate(
                """()=>{let a=[...document.querySelectorAll('#groups button,.effect')].map(x=>x.getBoundingClientRect());return document.documentElement.scrollWidth<=innerWidth && a.every((x,i)=>a.slice(i+1).every(y=>x.left>=y.right||x.right<=y.left||x.top>=y.bottom||x.bottom<=y.top))}"""
            ), width

        layout()
        buttons = p.locator("#groups button")
        assert buttons.count() == 8
        buttons.nth(6).press("Enter")
        assert p.locator("#panel article").count() == 4
        layout()
        p.click("#stage")
        assert buttons.count() == 7
        buttons.nth(3).click()
        assert p.locator("#panel article").count() == 6
        p.fill("input[type=search]", "وابستگي داور")
        assert p.locator("#G2").is_visible()
        p.fill("input[type=search]", "كيفيت نامعلوم")
        assert p.locator("#C2").is_visible()
        p.fill("input[type=search]", "هيچچچچ")
        assert "نتیجه‌ای" in p.inner_text("#status")
        p.click("#clear")
        p.click('form a[href="#G2"]')
        p.reload()
        p.wait_for_selector("#G2")
        layout()
        assert p.locator("li").count() == 12
        p.check('[name=A1][value="0"]')
        p.check('[name=B2][value="1"]')
        assert p.locator("li").count() == 11 and "خیر ۱" in p.inner_text("output")
        p.click("[type=reset]")
        p.wait_for_function("document.querySelectorAll('li').length===12")
        print(width, "passed")
    p.emulate_media(media="print")
    assert (
        p.locator(".printOnly article:visible").count() == 25
        and p.locator("fieldset label:visible").count() == 12
    )
    assert p.pdf(format="A4").startswith(b"%PDF")
    server.shutdown()
    assert not errors, errors
    print("print passed")
