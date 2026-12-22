"""Render the actual localized title, brand and map as a social preview."""

import shutil
from threading import Thread
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    page = browser.new_page(viewport={"width": 1200, "height": 630})
    with ThreadingHTTPServer(("127.0.0.1", 0), SimpleHTTPRequestHandler) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        page.goto(f"http://127.0.0.1:{server.server_port}/")
        server.shutdown()
    page.add_style_tag(content="""
      header,.hero p,.stats,.tools,.mapHead,#guide,.mapFoot,main>section:not(#map){display:none}
      main{width:100%;padding:16px 24px}
      .hero{padding:0 0 14px}
      h1{font-size:43px}
      .subtitle{font-size:18px}
      #map{padding:6px;margin:0}
      .viewport{border:none;max-height:none;padding:10px}
      #fish{min-width:0}
      .brand{justify-content:center;margin-bottom:5px;text-decoration:none;color:var(--ink)}
    """)
    page.evaluate(
        "document.querySelector('main').prepend(document.querySelector('.brand'))"
    )
    page.evaluate("document.fonts.ready")
    assert (
        page.locator("#fish").bounding_box()["y"]
        + page.locator("#fish").bounding_box()["height"]
        < 630
    )
    page.screenshot(path="preview.png")
