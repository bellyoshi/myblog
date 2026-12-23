"""講座ページ（static の HTML）に、ブログと同じヘッダーを書き込む。

使い方: my-blog フォルダーで  python scripts/course-header.py
何度動かしてもよい（前に書いた分は置き換える）。講座を足したときや、
layouts/_default/baseof.html のヘッダーを変えたときに、下の HEAD も直して動かす。
"""
import hashlib
import re
from pathlib import Path

COURSES = ("kame basic directx win32 compiler question diff debug asm bf "
           "editor compiler2 selfhost inside test ref").split()

HEAD = """<!-- site-head -->
<header class="site-head">
<div class="site-head-inner">
<a class="site-head-title" href="/">Active Basic By Yoshi 2nd</a>
<nav class="site-head-nav" aria-label="メイン">
<a href="/kame/">はじめての人へ</a>
<a href="/posts/actba64-course-reading-order/">講座</a>
<a href="/posts/">記事一覧</a>
</nav>
</div>
</header>
<!-- /site-head -->
"""

static = Path(__file__).resolve().parent.parent / "static"
ver = hashlib.md5((static / "css/head.css").read_bytes().replace(b"\r\n", b"\n")).hexdigest()[:8]
LINK = f'<link rel="stylesheet" href="/css/head.css?v={ver}">\n'

done = changed = 0
for course in COURSES:
    for path in sorted((static / course).rglob("*.html")):
        old = path.read_bytes().decode("utf-8")
        if "js/copy.js" not in old:  # 道具のページや、移動の案内だけのページ
            print("飛ばした:", path.relative_to(static))
            continue
        nl = "\r\n" if "\r\n" in old else "\n"
        s = re.sub(r"<!-- site-head -->.*?<!-- /site-head -->\r?\n", "", old, flags=re.S)
        s = re.sub(r'<link rel="stylesheet" href="/css/head\.css[^>]*>\r?\n', "", s)
        s, a = re.subn(r"</head>", lambda m: LINK.replace("\n", nl) + "</head>", s, count=1)
        s, b = re.subn(r"(<body[^>]*>)\r?\n", lambda m: m.group(1) + nl + HEAD.replace("\n", nl), s, count=1)
        if not (a and b):
            raise SystemExit(f"head か body が見つからない: {path}")
        done += 1
        if s != old:
            path.write_bytes(s.encode("utf-8"))
            changed += 1
print(f"{done} ページ中 {changed} ページを書きかえた")
