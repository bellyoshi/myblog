"""静的ページ（static の HTML）に、パンくずリストを書き込む。

使い方: my-blog フォルダーで  python scripts/breadcrumbs.py
何度動かしてもよい（前に書いた分は置き換える）。講座・リファレンス・アプリのページを
足したときや、題名を変えたとき、プレイグラウンドなどを新しい版に替えたときに動かす。
Hugo が作るページの分は layouts/partials/crumb.html にある。

階層:
  トップ > 講座 > 講座の名前 > Vol1 回の題名
  トップ > リファレンス > 項目
  トップ > サンプル作品集 > ジャンル > 作品 > ブラウザーで動かすページ
  トップ > プレイグラウンド など
"""
import hashlib
import html
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
STATIC = ROOT / "static"
COURSES = ("kame basic directx win32 compiler question diff debug asm bf "
           "editor compiler2 selfhost inside test").split()
# パンくずを付けないページ
SKIP = {
    "viewerby2nd/index.html",             # 独立した製品のページ
    "ref/win32api/index.html",            # 移動の案内だけのページ
    "googlef5c2b6a6fd987da3.html",        # Google の確認用
}
ver = hashlib.md5((STATIC / "css/crumb.css").read_bytes().replace(b"\r\n", b"\n")).hexdigest()[:8]
LINK = f'<link rel="stylesheet" href="/css/crumb.css?v={ver}">'
OLD = re.compile(r'[ \t]*<(div|nav) class="crumb[^>]*>.*?</\1>\r?\n')
BODY = r"<body[^>]*>[ \t]*\r?\n"

TOP = ("トップ", "/")
COURSE = ("講座", "/posts/actba64-course-reading-order/")
REF = ("リファレンス", "/ref/")
SAMPLES = ("サンプル作品集", "/samples/")
PLAY = ("プレイグラウンド", "/actba64/playground/")
FIRST = ("初代のサイト", "/abyoshi/")
PRIMER = ("ActiveBasic入門", "/abyoshi/activebasic/primer/")


def read(path):
    return path.read_bytes().decode("utf-8")


def text_of(pattern, s):
    """pattern の中身を、タグを取った文字にする"""
    m = re.search(pattern, s, re.S)
    return html.unescape(re.sub(r"<[^>]+>", "", m.group(1))).strip() if m else ""


def h1(s):
    return text_of(r"<h1[^>]*>(.*?)</h1>", s)


def course_name(course):
    return h1(read(STATIC / course / "index.html")).split(" ― ")[0]


def front(path, key):
    m = re.search(rf'^{key}: *"(.*)"', read(path), re.M)
    return m.group(1) if m else ""


# 作品のページから、ブラウザーで動かすページ（play・web_original）への対応
works = {}
for md in sorted((ROOT / "content/samples").glob("*.md")):
    for key, label in (("play", "ブラウザーで遊ぶ"), ("web_original", "もとの版（Pas2JS）")):
        url = front(md, key)
        if url:
            genre = front(md, "genre")
            works[url.split("#")[0]] = ([SAMPLES, (genre, f"/samples/?g={genre}"),
                                         (front(md, "title"), f"/samples/{md.stem}/")], label)

# 決まった場所のページ: 親の並びと、このページの名前
FIXED = {
    "browser/index.html": ([], "自作ブラウザー"),
    "ref/index.html": ([], "リファレンス"),
    "actba64/playground/index.html": ([], "プレイグラウンド"),
    "actba64/playground-n88/index.html": ([PLAY], "N88-BASIC"),
    "actba64/web/index.html": ([], "ブラウザーで exe を作る"),
    "apps/day026/hello.html": ([("記事一覧", "/posts/"), (front(ROOT / "content/posts/lazarus-day026-pas2js.md", "title"),
                                "/posts/lazarus-day026-pas2js/")], "動かすページ"),
    "abyoshi/index.html": ([], "初代のサイト"),
    "abyoshi/2004/index.html": ([FIRST], "2004年版"),
    "abyoshi/2005/index.html": ([FIRST], "2005年版"),
    "abyoshi/about/ab.html": ([FIRST], "ActiveBasicについて"),
    "abyoshi/about/hp.html": ([FIRST], "このホームページについて"),
    "abyoshi/link/index.html": ([FIRST], "リンク"),
    "abyoshi/missing.html": ([FIRST], "残っていないページ"),
    "abyoshi/activebasic/primer/index.html": ([FIRST], "ActiveBasic入門"),
    "abyoshi/activebasic/primer/002.html": ([FIRST, PRIMER], "第2回"),
    "abyoshi/activebasic/primer/004.html": ([FIRST, PRIMER], "第4回"),
}


def trail(rel, s):
    """親の並び（トップを除く）と、このページの名前"""
    if rel in FIXED:
        return FIXED[rel]
    url = "/" + rel.removesuffix("index.html")
    if url in works:
        return works[url]
    parts = rel.split("/")
    if parts[0] == "ref":
        return [REF], h1(s)
    if parts[0] in COURSES:
        name = course_name(parts[0])
        if len(parts) == 2:
            return [COURSE], name
        vol = text_of(r'<p class="vol">(.*?)</p>', s)
        return [COURSE, (name, f"/{parts[0]}/")], f"{vol} {h1(s)}".strip()
    raise SystemExit(f"パンくずの決まっていないページ: {rel}（FIXED か SKIP に足す）")


def crumb(parents, name, cls="", style="", link_style=""):
    links = "".join(f'<a href="{html.escape(u)}"{link_style}>{html.escape(n, quote=False)}</a> &gt; ' for n, u in [TOP] + parents)
    return (f'<nav class="crumb{cls}" aria-label="パンくずリスト"{style}>{links}'
            f'<span aria-current="page">{html.escape(name, quote=False)}</span></nav>')


def insert(s, pattern, line, rel, before=False):
    """pattern のすぐ後ろ（before なら前）に 1 行入れる"""
    s, n = re.subn(pattern, lambda m: line + m.group(0) if before else m.group(0) + line, s, count=1, flags=re.I)
    if not n:
        raise SystemExit(f"入れる場所が見つからない: {rel}")
    return s


done = changed = 0
for path in sorted(STATIC.rglob("*.html")):
    rel = path.relative_to(STATIC).as_posix()
    if rel in SKIP:
        continue
    old = read(path)
    nl = "\r\n" if "\r\n" in old else "\n"
    s = OLD.sub("", old, count=1)
    parents, name = trail(rel, s)
    if not name:
        raise SystemExit(f"題名が無い: {rel}")
    area = rel.split("/")[0]

    if area == "abyoshi":  # 復元したページの見た目に触らないように、style をじかに書く
        line = crumb(parents, name, style=' style="font:13px/1.6 sans-serif; color:#333;"', link_style=' style="color:#0645ad;"') + nl
        banner = '<div style="all:initial;[^>]*>\r?\n'
        s = insert(s, banner if re.search(banner, s) else BODY, line, rel)
    else:
        if "/css/crumb.css" in s:
            s = re.sub(r'<link rel="stylesheet" href="/css/crumb\.css[^>]*>', LINK, s, count=1)
        else:
            s = insert(s, r"[ \t]*</head>", LINK + nl, rel, before=True)
        if area == "apps" or rel == "actba64/badon/index.html":
            s = insert(s, BODY, crumb(parents, name, " crumb-bar") + nl, rel)
        elif rel.startswith("actba64/playground"):
            # もとからあるトップへのリンクは、パンくずに置き換える
            s = re.sub(r'[ \t]*<a href="/" style="order:1;[^>]*>.*?</a>\r?\n', "", s)
            s = insert(s, BODY, crumb(parents, name, " crumb-tool") + nl, rel)
        elif "<!-- /site-head -->" in s:
            s = insert(s, r'<(div class="page"|main class="top")>\r?\n', crumb(parents, name) + nl, rel)
        else:
            s = insert(s, BODY, crumb(parents, name) + nl, rel)
        if rel == "actba64/badon/index.html":  # 帯の高さだけ、ゲームの画面を小さくする
            s = s.replace("window.innerHeight / height", "(window.innerHeight - 30) / height")
    done += 1
    if s != old:
        path.write_bytes(s.encode("utf-8"))
        changed += 1
print(f"{done} ページ中 {changed} ページを書きかえた")
