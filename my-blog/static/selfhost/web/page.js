// page.js — セルフホスト・コンパイラー HTML 版の画面
// ソースは講座の actba32-selfhost.zip をブラウザの中でほどいて使う。サーバーには何も送らない。
"use strict";

// stage2（Windows の上で本物のツールが自分自身から作った exe）の SHA-256
const STAGE2_SHA256 = {
  "abc.exe": "2a1abe17b64033db7d3e98c7c46d6ed24288b4f273054160c19ce8bf9ea15d21",
  "abassembler.exe": "a60e63938bafa036886b6748a64ef4ca0e417649e17945319d418dce38bf4fd7",
  "ablinker.exe": "5858e9f7384b76d3db1209d43e69dd5f9826e64c740759cb5692919b11b4f808",
  "abpc.exe": "db74a33d14c14f5470b40ade18cc75217ea8eb9fb587826ef15a251946911c71",
};
const ZIP_URL = "../actba32-selfhost.zip";
const ZIP_ROOT = "actba32/";

// ===== 仮想ファイルシステム（キーは小文字・"/" 区切り）=====
const files = new Map();   // key → { name, bytes, enc }
const keyOf = p => p.replace(/\\/g, "/").replace(/^\.\//, "").toLowerCase();
const vfs = { read: p => (files.has(keyOf(p)) ? files.get(keyOf(p)).bytes : null) };

// ===== zip をほどく（無圧縮と deflate だけ）=====
async function inflateRaw(data) {
  const ds = new DecompressionStream("deflate-raw");
  const stream = new Blob([data]).stream().pipeThrough(ds);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
const utf8Strict = new TextDecoder("utf-8", { fatal: true });
const sjis = new TextDecoder("shift_jis");
function decodeName(b) {
  try { return utf8Strict.decode(b); } catch { return sjis.decode(b); }
}
async function unzip(buf) {
  const u8 = new Uint8Array(buf);
  const dv = new DataView(buf);
  let eocd = u8.length - 22;
  while (eocd >= 0 && dv.getUint32(eocd, true) !== 0x06054b50) eocd--;
  if (eocd < 0) throw new Error("zip の終わりが見つかりません");
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const out = [];
  for (let i = 0; i < count; i++) {
    const method = dv.getUint16(p + 10, true);
    const csize = dv.getUint32(p + 20, true);
    const nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const name = decodeName(u8.subarray(p + 46, p + 46 + nlen));
    p += 46 + nlen + xlen + clen;
    if (name.endsWith("/")) continue;
    const start = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true);
    const raw = u8.subarray(start, start + csize);
    out.push({ name, bytes: method === 0 ? raw.slice() : await inflateRaw(raw) });
  }
  return out;
}

// ===== 文字コード（表示は UTF-8 か Shift_JIS、保存は元の文字コードに戻す）=====
let sjisTable = null;
function encodeSjis(text) {
  if (!sjisTable) {
    sjisTable = new Map();
    for (let b = 0xA1; b <= 0xDF; b++) sjisTable.set(sjis.decode(new Uint8Array([b])), [b]);
    for (let hi = 0x81; hi <= 0xFC; hi++) {
      if (hi > 0x9F && hi < 0xE0) continue;
      for (let lo = 0x40; lo <= 0xFC; lo++) {
        if (lo === 0x7F) continue;
        const ch = sjis.decode(new Uint8Array([hi, lo]));
        if (ch.length === 1 && ch !== "\uFFFD" && !sjisTable.has(ch)) sjisTable.set(ch, [hi, lo]);
      }
    }
  }
  const out = [];
  for (const ch of text) {
    const c = ch.codePointAt(0);
    if (c < 0x80) out.push(c);
    else out.push(...(sjisTable.get(ch) || [0x3F]));   // 表せない文字は ?
  }
  return new Uint8Array(out);
}
// ActiveBasic のソースはふつう Shift_JIS。ASCII 以外を含み、UTF-8 として正しく読めるときだけ UTF-8 とみなす
// （ASCII だけのファイルに日本語を書き足したら Shift_JIS で保存する。exe の中の文字列が CP932 になるように）
function decodeText(bytes) {
  if (bytes.some(b => b >= 0x80)) {
    try { return { text: utf8Strict.decode(bytes), enc: "utf-8" }; } catch { /* Shift_JIS */ }
  }
  return { text: sjis.decode(bytes), enc: "shift_jis" };
}
const encodeText = (text, enc) => (enc === "utf-8" ? new TextEncoder().encode(text) : encodeSjis(text));

// ===== 画面 =====
const $ = id => document.getElementById(id);
const fileListEl = $("files"), editorEl = $("editor"), curNameEl = $("curname"), encEl = $("enc");
const targetEl = $("target"), logEl = $("log"), outEl = $("outputs"), statusEl = $("status");
let current = null;     // 開いているファイルのキー
let dirty = false;

const TEXT_EXT = /\.(abp|sbp|pj|idx|wbp|wnd|md|txt|ps1|py)$/i;
const BUILDABLE = /\.(pj|abp)$/i;

function setStatus(msg, cls) {
  statusEl.textContent = msg;
  statusEl.className = cls || "";
}

function renderFileList() {
  const keys = [...files.keys()].sort((a, b) => {
    const da = a.includes("/"), db = b.includes("/");
    return da === db ? a.localeCompare(b) : da ? 1 : -1;
  });
  fileListEl.innerHTML = "";
  for (const k of keys) {
    const f = files.get(k);
    if (!TEXT_EXT.test(f.name)) continue;
    const li = document.createElement("li");
    li.textContent = f.name;
    li.dataset.key = k;
    if (k === current) li.className = "sel";
    li.addEventListener("click", () => openFile(k));
    fileListEl.appendChild(li);
  }
  const prev = targetEl.value;
  targetEl.innerHTML = "";
  for (const k of keys) {
    const f = files.get(k);
    if (!BUILDABLE.test(f.name) || /_combined\.abp$/i.test(f.name)) continue;
    const o = document.createElement("option");
    o.value = f.name;
    o.textContent = f.name;
    targetEl.appendChild(o);
  }
  if (prev) targetEl.value = prev;
}

function flushEditor() {
  if (current && dirty) {
    const f = files.get(current);
    f.bytes = encodeText(editorEl.value.replace(/\r?\n/g, "\r\n"), f.enc);
    dirty = false;
  }
}

function openFile(k) {
  flushEditor();
  current = k;
  const f = files.get(k);
  const d = decodeText(f.bytes);
  f.enc = f.enc || d.enc;
  editorEl.value = d.text.replace(/\r\n/g, "\n");
  curNameEl.textContent = f.name;
  encEl.textContent = f.enc === "utf-8" ? "UTF-8" : "Shift_JIS";
  for (const li of fileListEl.children) li.className = li.dataset.key === k ? "sel" : "";
  if (BUILDABLE.test(f.name)) targetEl.value = f.name;
}

editorEl.addEventListener("input", () => { dirty = true; });

async function sha256(bytes) {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(h, b => b.toString(16).padStart(2, "0")).join("");
}

function downloadLink(name, bytes) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([bytes], { type: "application/octet-stream" }));
  a.download = name.replace(/^.*[\\/]/, "");
  a.textContent = a.download;
  return a;
}

// abpc を動かして、ログと出来たファイルを並べる
async function build(target) {
  flushEditor();
  const t0 = performance.now();
  const r = abpc(vfs, target);
  const ms = Math.round(performance.now() - t0);
  return { r, ms };
}

async function showBuild(target) {
  setStatus(target + " をビルドしています…");
  await new Promise(res => setTimeout(res, 20));   // 表示を先に出す
  const { r, ms } = await build(target);
  logEl.textContent = r.log.join("\n");
  outEl.innerHTML = "";
  if (!r.exe) {
    setStatus("ビルドできませんでした。ログを見てください（" + ms + " ミリ秒）", "err");
    return;
  }
  const rows = [];
  for (const [name, bytes] of Object.entries(r.files)) {
    const li = document.createElement("li");
    li.appendChild(downloadLink(name, bytes));
    li.appendChild(document.createTextNode(`（${bytes.length.toLocaleString()} バイト）`));
    rows.push(li);
  }
  rows.forEach(li => outEl.appendChild(li));
  const exeName = Object.keys(r.files).find(n => /\.exe$/i.test(n));
  const base = exeName.replace(/^.*[\\/]/, "").toLowerCase();
  const hash = await sha256(r.exe);
  let note = "";
  if (STAGE2_SHA256[base]) {
    note = hash === STAGE2_SHA256[base]
      ? "　Windows の stage2 と SHA-256 が一致しました"
      : "　Windows の stage2 とは違う exe です（ソースを書き換えた？）";
  }
  setStatus(`できました（${ms} ミリ秒）: ${base}  SHA-256 ${hash.slice(0, 16)}…${note}`, "ok");
}

// 4 本の道具をビルドして、stage2 と比べる
async function selfHost() {
  const rows = $("selfhost-rows");
  rows.innerHTML = "";
  for (const pj of ["abc.pj", "abassembler.pj", "ablinker.pj", "abpc.pj"]) {
    const tr = document.createElement("tr");
    tr.innerHTML = `<td>${pj}</td><td colspan="3">ビルド中…</td>`;
    rows.appendChild(tr);
    await new Promise(res => setTimeout(res, 20));
    const { r, ms } = await build(pj);
    const exeName = pj.replace(".pj", ".exe");
    if (!r.exe) {
      tr.innerHTML = `<td>${pj}</td><td colspan="3" class="err">失敗（ログを見てください）</td>`;
      logEl.textContent = r.log.join("\n");
      continue;
    }
    const hash = await sha256(r.exe);
    const match = hash === STAGE2_SHA256[exeName];
    tr.innerHTML = `<td>${pj}</td><td>${r.exe.length.toLocaleString()}</td><td>${ms} ms</td>` +
      `<td class="${match ? "ok" : "err"}">${match ? "一致" : "違う"}</td>`;
    tr.children[1].appendChild(document.createTextNode(" "));
    tr.children[1].appendChild(downloadLink(exeName, r.exe));
  }
}

$("build").addEventListener("click", () => showBuild(targetEl.value));
$("selfhost").addEventListener("click", selfHost);
$("add").addEventListener("change", async e => {
  for (const file of e.target.files) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    files.set(keyOf(file.name), { name: file.name, bytes, enc: decodeText(bytes).enc });
  }
  renderFileList();
  e.target.value = "";
});
$("reset").addEventListener("click", async () => {
  if (!confirm("書き換えたファイルと追加したファイルを捨てて、zip の中身に戻しますか？")) return;
  await load();
});

async function load() {
  setStatus("ソース（actba32-selfhost.zip）を読み込んでいます…");
  files.clear();
  current = null;
  dirty = false;
  editorEl.value = "";
  curNameEl.textContent = "";
  try {
    const res = await fetch(ZIP_URL);
    if (!res.ok) throw new Error(res.status + " " + res.statusText);
    for (const { name, bytes } of await unzip(await res.arrayBuffer())) {
      if (!name.startsWith(ZIP_ROOT)) continue;
      const rel = name.substring(ZIP_ROOT.length);
      files.set(keyOf(rel), { name: rel, bytes, enc: null });
    }
  } catch (e) {
    setStatus("zip を読み込めませんでした: " + e.message, "err");
    return;
  }
  renderFileList();
  openFile(keyOf("abpsample/hello.abp"));
  setStatus(`${files.size} 個のファイルを読み込みました。ビルドするファイルを選んで「ビルド」を押してください。`);
}

if (typeof DecompressionStream === "undefined") {
  setStatus("このブラウザは DecompressionStream に対応していないため、zip を開けません。新しい Chrome / Edge / Firefox / Safari で開いてください。", "err");
} else {
  load();
}
