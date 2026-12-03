"""Stamp index.html with a version made from the files it loads, so browsers never mix old and new ones.

    python3 tools/stamp.py            run before every commit that changes the site
    python3 tools/stamp.py --check    fails if the stamp is out of date
"""
import hashlib, re, sys
from pathlib import Path

root = Path(__file__).parents[1]
files = ["style.css", "engine.js", "scene.js", "app.js", "data.json"]
version = hashlib.sha256(b"".join((root / f).read_bytes() for f in files)).hexdigest()[:10]
page = root / "index.html"
old = page.read_text(encoding="utf-8")
new, n = re.subn(r'"(style\.css|engine\.js|scene\.js|app\.js)(?:\?v=\w+)?"', rf'"\1?v={version}"', old)
assert n == 4, f"expected 4 files in index.html, found {n}"
if "--check" in sys.argv:
    sys.exit(0 if new == old else "index.html is out of date: run python3 tools/stamp.py")
page.write_text(new, encoding="utf-8")
print("stamped", version)
