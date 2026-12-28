from html.parser import HTMLParser
from pathlib import Path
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


root = Path(__file__).resolve().parents[1]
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
        target = (root / unquote(url.path).lstrip("/")).resolve() if url.path else path
        if not target.is_file():
            errors.append(f"{path.name}: missing local resource {reference}")
        elif url.fragment and target in pages and unquote(url.fragment) not in pages[target].ids:
            errors.append(f"{path.name}: missing anchor {reference}")

if not (root / "hero.webp").is_file():
    errors.append("style.css: missing hero.webp")
if errors:
    raise SystemExit("\n".join(errors))
print(f"Validated {len(pages)} HTML pages and their local resources.")
