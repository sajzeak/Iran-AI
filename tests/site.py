"""Exercise the generated site from a GitHub Pages-style subdirectory."""

import json
import shutil
import subprocess
import tempfile
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from threading import Thread
from xml.etree import ElementTree

from playwright.sync_api import sync_playwright, expect


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def layout(p):
    p.evaluate("document.fonts.ready")
    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
    if p.is_visible("#fish"):
        assert p.evaluate("""()=> {
          const labels=[...document.querySelectorAll('#fish text')].map(x=>x.getBoundingClientRect())
          return labels.every((x,i)=>labels.slice(i+1).every(y=>
            x.left>=y.right||x.right<=y.left||x.top>=y.bottom||x.bottom<=y.top))
        }""")


def map_checks(p, width):
    expect(p.locator("#fish .branch")).to_have_count(8)
    expect(p.locator("#fish a")).to_have_count(25)
    if width >= 1000:
        p.locator("#fish .branch").first.press("Enter")
        expect(p.locator('#fish a[href="#A1"]')).to_be_hidden()
        p.click("#fold")
        expect(p.locator("#fish a:visible")).to_have_count(0)
        p.click("#fold")
        p.click('#fish a[href="#C1"]')
    else:
        p.click("#menuButton")
        expect(p.locator("#menu")).to_be_visible()
        p.click('#menu a[href="#map"]')
        p.locator("#tree summary").nth(2).click()
        p.click('#tree a[href="#C1"]')
    expect(p.locator("#detail")).to_contain_text(d["items"][6]["why"])
    expect(p.locator("#fish .rib.active a.active")).to_have_attribute("href", "#C1")
    p.keyboard.press("Escape")
    expect(p.locator("dialog")).to_be_hidden()
    p.click("#full")
    expect(p.locator("#map.wide")).to_be_visible()
    before = p.locator("#fish").bounding_box()["width"]
    p.click("#in")
    assert p.locator("#fish").bounding_box()["width"] > before
    p.click("#resetZoom")
    p.click("#full")
    expect(p.locator("#map.wide")).to_have_count(0)
    p.select_option("#focus", "G1")
    expect(p.locator('#relations a[href="#H1"]')).to_be_visible()
    expect(p.locator(".timeline details")).to_have_count(7)
    p.click("#theme")
    expect(p.locator("html")).to_have_class("js dark")
    p.click("#theme")


def find(p):
    for term, id in [
        ("وابستگي داور", "G2"),
        ("كيفيت نامعلوم", "C2"),
        ("داده", "C1"),
        ("دیتا", "C1"),
        ("تضاد منافع", "F1"),
        ("ددلاین", "H1"),
        ("پایپ‌لاین", "D3"),
        ("pipeline", "D3"),
        ("Model Drift", "H3"),
    ]:
        p.fill("input[type=search]", term)
        expect(p.locator("#" + id)).to_be_visible()
    p.fill("input[type=search]", "هيچچچچ")
    expect(p.locator("#status")).to_contain_text("نتیجه‌ای")
    p.click("#clear")
    p.select_option("#stage", "4")
    expect(p.locator("#records article:visible")).to_have_count(6)
    p.select_option("#topic", "G")
    expect(p.locator("#records article:visible")).to_have_count(4)
    p.click("#clear")
    p.click('#G2 a[data-issue="G2"]')
    p.reload()
    expect(p.locator("#record-title")).to_contain_text("وابستگی داور")
    p.click("#close")
    expect(p.locator("dialog")).to_be_hidden()


def check(p):
    expect(p.locator("#results li")).to_have_count(0)
    p.check('[name=result][value="1"]')
    p.check('[name=time][value="0"]')
    p.check('[name=authority][value="2"]')
    p.click("#next")
    p.check('[name=quality][value="1"]')
    expect(p.locator("#results li")).to_have_count(4)
    expect(p.locator("#results>div:visible")).to_have_count(4)
    expect(p.locator("output")).to_contain_text("بی‌پاسخ ۱۶")
    assert not p.evaluate("localStorage.length")
    p.click("[type=reset]")
    expect(p.locator("#results li")).to_have_count(0)


def projects(p):
    p.check('[name=result][value="0"]')
    p.once("dialog", lambda modal: modal.accept("Test 1"))
    p.check("#persist")
    p.once("dialog", lambda modal: modal.accept("Test 2"))
    p.click("#newProject")
    expect(p.locator("#results li")).to_have_count(0)
    p.check('[name=result][value="1"]')
    p.reload()
    expect(p.locator('[name=result][value="1"]')).to_be_checked()
    p.select_option("#projects", "0")
    expect(p.locator('[name=result][value="0"]')).to_be_checked()
    p.once("dialog", lambda modal: modal.accept())
    p.click("#deleteProject")
    expect(p.locator("#projects option")).to_have_count(1)
    with p.expect_download() as file:
        p.click("#download")
    assert "Test 2" in file.value.path().read_text()
    p.once("dialog", lambda modal: modal.accept())
    p.uncheck("#persist")
    assert not p.evaluate("localStorage.length")


def export(p):
    for ext in ["svg", "png"]:
        with p.expect_download() as file:
            p.click("#" + ext)
        raw = file.value.path().read_bytes()
        if ext == "svg":
            svg = ElementTree.fromstring(raw)
            assert len(svg.findall(".//{*}a")) == 25 and b"font/woff2" in raw
        else:
            assert raw.startswith(b"\x89PNG") and len(raw) > 20000
    p.emulate_media(media="print")
    expect(p.locator("#records .body:visible")).to_have_count(25)
    expect(p.locator("fieldset:visible")).to_have_count(len(d["questions"]))
    assert p.pdf(format="A4").startswith(b"%PDF")
    p.evaluate("window.print=()=>{};document.getElementById('pdf').click()")
    expect(p.locator("#records")).to_be_hidden()
    expect(p.locator("#report")).to_be_visible()
    assert p.pdf(format="A4").startswith(b"%PDF")


d = json.loads(Path("data.json").read_text())
ids = {x["id"] for x in d["items"]}
assert (
    len(ids) == len(d["items"]) == 25
    and len(d["questions"]) == 20
    and len(d["research"]) == 15
)
assert all(q["id"] in ids for q in d["questions"]) and set(d["related"]) <= ids
assert {x["stage"] for x in d["items"]} == set(range(1, 8))
with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
    root = Path(tmp) / "Iran-AI"
    root.mkdir()
    for file in [
        "build.mjs",
        "app.js",
        "data.json",
        "en.json",
        "style.css",
        "preview.png",
    ]:
        shutil.copy(file, root)
    for directory in ["icons", "fonts"]:
        shutil.copytree(directory, root / directory)
    subprocess.run(["node", "build.mjs"], cwd=root, check=True)
    for file in ["index.html", "en.html"]:
        assert (root / file).read_bytes() == Path(
            file
        ).read_bytes(), "Run node build.mjs"
    server = ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=tmp))
    Thread(target=server.serve_forever, daemon=True).start()
    b = pw.chromium.launch(executable_path=shutil.which("chromium"))
    p = b.new_page()
    p.set_default_timeout(3500)
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.on("response", lambda r: errors.append(r.url) if r.status >= 400 else None)
    url = f"http://127.0.0.1:{server.server_port}/Iran-AI/"
    for width in [1440, 768, 360]:
        p.set_viewport_size(dict(width=width, height=950))
        p.goto(url)
        assert "نسخهٔ ۱" in p.inner_text(".version")
        layout(p)
        map_checks(p, width)
        find(p)
        check(p)
        layout(p)
        print(width, "passed")
    projects(p)
    print("project storage passed")
    p.set_viewport_size(dict(width=1440, height=950))
    p.goto(url + "en.html")
    layout(p)
    p.click('#fish a[href="#F1"]')
    expect(p.locator("#detail")).to_contain_text("Conflicts of interest")
    p.click("#close")
    p.goto(url)
    export(p)
    print("English, downloads and print passed")
    static = b.new_page(java_script_enabled=False)
    static.goto(url + "#C2")
    expect(static.locator("#C2 .body")).to_be_visible()
    expect(static.locator("#records article")).to_have_count(25)
    d["topics"].append(
        dict(id="Z", name="آزمون", en="Test", level="exec", color="#14334b")
    )
    d["items"][-1]["topic"] = "Z"
    (root / "data.json").write_text(json.dumps(d))
    subprocess.run(["node", "build.mjs"], cwd=root, check=True)
    static.goto(url + "?expanded=1")
    expect(static.locator(".rib")).to_have_count(9)
    expect(static.locator('.rib[data-topic="Z"] a')).to_have_count(1)
    server.shutdown()
    assert not errors, errors
    print("static rendering and ninth branch passed")
