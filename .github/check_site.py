import argparse
import json
import os
from html.parser import HTMLParser
from pathlib import Path
from shutil import copy2
from urllib.parse import unquote, urlsplit


class Page(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.ids = set()
        self.references = []
        self.back_top_count = 0
        self.in_footer = False
        self.footer_text = []
        self.feed(path.read_text(encoding="utf-8"))

    def handle_starttag(self, tag, attributes):
        if tag == "footer":
            self.in_footer = True
        attrs = dict(attributes)
        if "id" in attrs:
            self.ids.add(attrs["id"])
        for attribute in ("src", "href"):
            if attrs.get(attribute):
                self.references.append(attrs[attribute])
        if "back-top" in attrs.get("class", "").split():
            self.back_top_count += 1

    def handle_endtag(self, tag):
        if tag == "footer":
            self.in_footer = False

    def handle_data(self, data):
        if self.in_footer:
            self.footer_text.append(data)


source = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument("--package", type=Path, help="Copy and validate the static site in this directory")
args = parser.parse_args()
root = source
if args.package:
    root = args.package.resolve()
    root.mkdir(parents=True, exist_ok=True)
    if any(root.iterdir()):
        parser.error("--package requires an empty directory")
    files = [*source.glob("*.html")]
    files += [
        source / name for name in (
            "style.css", "site.js", "news.js", "news-config.json",
            "brand.png", "hero.webp", "service.jpg", "wechat.jpg",
            "assets/news-encrypted.v1.json",
            "assets/vendor/noble-ciphers-2.4.0/aes.js",
            "assets/vendor/noble-ciphers-2.4.0/_polyval.js",
            "assets/vendor/noble-ciphers-2.4.0/utils.js",
            "assets/vendor/noble-ciphers-2.4.0/LICENSE",
        )
    ]
    files += [
        file
        for folder in (source / "assets/image", source / "assets/uploadfile", source / "catalog")
        for file in folder.rglob("*")
        if file.is_file() and file.suffix.lower() in {".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg"}
    ]
    for file in files:
        target = root / file.relative_to(source)
        target.parent.mkdir(parents=True, exist_ok=True)
        copy2(file, target)

    api_origin = os.environ.get("NEWS_API_ORIGIN", "").strip()
    if api_origin:
        url = urlsplit(api_origin)
        if (url.scheme not in {"http", "https"} or not url.hostname or url.username is not None
                or url.path not in {"", "/"} or url.query or url.fragment):
            parser.error("NEWS_API_ORIGIN must be an HTTP(S) origin without a path or credentials")
        (root / "news-config.json").write_text(
            json.dumps({"apiOrigin": api_origin}, indent=2) + "\n", encoding="utf-8"
        )

pages = {path: Page(path) for path in root.glob("*.html")}
errors = []
for path, page in pages.items():
    if page.back_top_count != 1:
        errors.append(f"{path.name}: expected one back-to-top control")
    if "成府路28号" in "".join(page.footer_text):
        errors.append(f"{path.name}: footer still contains the company address")
    for reference in page.references:
        url = urlsplit(reference)
        if url.scheme or url.netloc:
            continue
        if url.path.startswith("/"):
            errors.append(f"{path.name}: use a relative resource path for {reference}")
            continue
        target = (path.parent / unquote(url.path)).resolve() if url.path else path
        if not target.is_relative_to(root) or not target.is_file():
            errors.append(f"{path.name}: missing local resource {reference}")
        elif url.fragment and target in pages and unquote(url.fragment) not in pages[target].ids:
            errors.append(f"{path.name}: missing anchor {reference}")

if not (root / "hero.webp").is_file():
    errors.append("style.css: missing hero.webp")
if errors:
    raise SystemExit("\n".join(errors))
print(f"Validated {len(pages)} HTML pages and their local resources.")
