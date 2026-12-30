"""Exercise the staged reader in local Chromium without a preview server."""
import argparse
import json
from pathlib import Path
from urllib.parse import unquote, urlsplit

from scripts.package_site import OUT, ROOT, public_paths

BASE = "https://ihb.invalid/international-healthcare-brief/"
SIZES = {1440: 900, 390: 844, 320: 640}


def staged_files():
    """Serve only packaged public paths, and reject stale builds."""
    files = {}
    for source in public_paths(ROOT):
        name = source.relative_to(ROOT).as_posix()
        target = OUT / name
        if (
            not target.is_file() or target.resolve() != target
            or target.read_bytes() != source.read_bytes()
        ):
            raise SystemExit(f"Missing or stale {name}. Run python3 scripts/package_site.py")
        files[name] = target
    return files


def bermuda_sources(files):
    research = json.loads(files["data/market-research.json"].read_bytes())
    channels = {c["id"]: c["url"] for c in research["channels"]}
    for brief in research["briefs"]:
        if brief["market"] == "Bermuda" and brief.get("headlineSources"):
            return {channels[key] for key in brief["headlineSources"]}
    raise SystemExit("No Bermuda headline sources in staged research")


def journey(page, width, expected, screenshots):
    def check_layout(state):
        actual, content = page.evaluate("""async () => {
          await document.fonts.ready;
          return [innerWidth, document.documentElement.scrollWidth];
        }""")
        if actual != width or content > width:
            raise AssertionError(f"{state} viewport {actual}px, page {content}px")

        if screenshots:
            page.screenshot(path=screenshots / f"{width}-{state}.png")

    page.goto(BASE)
    page.locator("#atlas [data-pin]").first.wait_for()
    stories = page.locator(".digest-item .story")
    if stories.count() != 5:
        raise AssertionError(f"Expected five News stories, got {stories.count()}")
    check_layout("Explore")
    page.locator('[data-do="pick-country"]:visible').click()
    page.locator('[data-choice="country"][data-value="Bermuda"]').click()
    page.wait_for_url(BASE + "markets/?country=Bermuda*")
    citation = page.locator(".market-lede .ref-mark").first
    citation.wait_for()
    page.reload()  # Also exercise direct entry under the Pages subdirectory.
    citation.wait_for()
    check_layout("Bermuda")
    citation.click()
    links = page.locator('#record-dialog[open] a[href^="https://"]')
    links.first.wait_for()
    actual = set(links.evaluate_all("links => links.map(a => a.getAttribute('href'))"))
    if not expected.issubset(actual):
        raise AssertionError(f"Missing Bermuda source links: {sorted(expected - actual)}")
    check_layout("Sources")
    page.keyboard.press("Escape")
    page.locator("#record-dialog[open]").wait_for(state="hidden")
    if not citation.evaluate("el => document.activeElement === el"):
        raise AssertionError("Closing the source drawer did not restore focus")


def check_width(browser, files, width, screenshots):
    errors = []

    def serve(route):
        url = route.request.url
        if url.startswith(BASE):
            name = unquote(urlsplit(url[len(BASE):]).path)
            path = files.get(name + "index.html" if not name or name.endswith("/") else name)
            if path:
                route.fulfill(path=path)
                return
        errors.append(f"Unpackaged request {url}")
        route.abort()

    with browser.new_context(
        viewport={"width": width, "height": SIZES[width]},
        has_touch=width < 600,
        service_workers="block",
    ) as context:
        context.route("**/*", serve)
        page = context.new_page()
        page.set_default_timeout(5000)
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
        page.on("requestfailed", lambda req: errors.append(f"{req.failure} {req.url}"))
        try:
            journey(page, width, bermuda_sources(files), screenshots)
        finally:
            for error in errors:
                print(f"{width}px: {error}", flush=True)
    if errors:
        raise SystemExit(f"{width}px browser errors")
    print(f"{width}px OK  Explore → Bermuda → reload → sources → Escape", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--width", type=int, choices=SIZES, help="Check only this CSS width")
    parser.add_argument("--chromium", help="Optional local Chromium executable path")
    parser.add_argument("--screenshots", type=Path, help="Save viewport PNGs in a new directory")
    args = parser.parse_args()
    files = staged_files()
    try:
        from playwright.sync_api import Error, sync_playwright
    except ImportError:
        raise SystemExit("Install Python Playwright first. See scripts/README.md")
    if args.screenshots:
        if args.screenshots.resolve().is_relative_to(ROOT):
            raise SystemExit("Choose a screenshot directory outside the checkout")
        try:
            args.screenshots.mkdir()
        except OSError as exc:
            raise SystemExit(f"Use a new screenshot directory: {exc}")
    with sync_playwright() as playwright:
        with playwright.chromium.launch(executable_path=args.chromium) as browser:
            for width in [args.width] if args.width else SIZES:
                try:
                    check_width(browser, files, width, args.screenshots)
                except (Error, AssertionError) as exc:
                    raise SystemExit(f"{width}px failed: {exc}") from exc


if __name__ == "__main__":
    main()
