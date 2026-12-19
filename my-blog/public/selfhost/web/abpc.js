// abpc.js — abpc.abp（ビルドの司令塔）を JavaScript に移したもの
// abpc(vfs, inName) は { exe: Uint8Array か null, files: { パス: Uint8Array }, log: 文字列の配列 } を返す。
//   files には途中で書いたファイル（*_combined.abp / *.tmp / .asm / .obj / .exe）が入る。
//   vfs.read(path) はファイルのバイト列か null。path は "\" 区切りのこともある。
//
// 元の abpc は abc.exe / abassembler.exe / ablinker.exe を CreateProcess で順に起動する。
// ここではその代わりに abc.js / abassembler.js / ablinker.js の関数を呼ぶ。
// 文字列は abc.js と同じく 1 バイト = 1 文字の JavaScript 文字列。
(function (root) {
  "use strict";

  const tools = typeof module !== "undefined" && module.exports
    ? { ...require("./abc.js"), ...require("./abassembler.js"), ...require("./ablinker.js") }
    : root;

  const MAX_SOURCES = 32;
  const MAX_INCLUDES = 64;
  const CH_NL = 10, CH_CR = 13, CH_SP = 32, CH_TAB = 9, CH_DQUOTE = 34, CH_SQUOTE = 39, CH_HASH = 35;

  const toStr = b => { let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192)); return s; };
  const toBytes = s => { const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; };
  const cstr = s => { const z = s.indexOf("\0"); return z < 0 ? s : s.substring(0, z); };
  const isSpace = c => c === CH_SP || c === CH_TAB || c === CH_CR || c === CH_NL;
  const toLower = c => (c >= 65 && c <= 90 ? c + 32 : c);
  const Lower$ = s => s.replace(/[A-Z]+/g, m => m.toLowerCase());
  function Trim$(s) {
    let i = 0, j = s.length - 1;
    while (i <= j && isSpace(s.charCodeAt(i))) i++;
    while (j >= i && isSpace(s.charCodeAt(j))) j--;
    return s.substring(i, j + 1);
  }
  function DirOf$(path) {
    const k = Math.max(path.lastIndexOf("\\"), path.lastIndexOf("/"));
    return k >= 0 ? path.substring(0, k + 1) : "";
  }
  // 拡張子を除いたパス（最後の区切りより後ろの最後の "."）
  function BaseName$(path) {
    const dot = path.lastIndexOf(".");
    return dot > Math.max(path.lastIndexOf("\\"), path.lastIndexOf("/")) ? path.substring(0, dot) : path;
  }
  const FileNameOnly$ = path => path.substring(DirOf$(path).length);

  function abpc(vfs, inName) {
    const log = [];
    const files = {};
    const Print = s => log.push(s);
    // 書いたファイルは files にも置き、後のツールから読めるようにする
    const written = {};
    const key = p => p.replace(/\//g, "\\").toLowerCase();
    const read = p => (Object.prototype.hasOwnProperty.call(written, key(p)) ? written[key(p)] : vfs.read(p));
    const write = (p, bytes) => { written[key(p)] = bytes; files[p] = bytes; };
    const FileExists = p => (read(p) ? 1 : 0);
    // LoadTextFile$: NUL までの文字列（開けなければ ""）
    const LoadTextFile$ = p => { const b = read(p); return b ? cstr(toStr(b)) : ""; };
    const view = { read };

    // ----- Include/default -----
    const DefaultIncludeIdx$ = () => (FileExists("Include\\default\\default.idx") ? "Include\\default\\default.idx" : "");

    let gSources = [], gAbcSources = [];
    let gOutExe = "", gPlatform = 0, gProjDir = "", gProjName = "";
    let gIncSeen = [];
    let gExpandOk = 0;
    let gCombine = "";
    let gCombinedAbp = "";
    let gPreparedAbp = "";

    function StripCommentPj$(s) {
      let inQ = 0;
      for (let i = 0; i < s.length; i++) {
        const c = s.charCodeAt(i);
        if (inQ) { if (c === CH_DQUOTE) inQ = 0; }
        else if (c === CH_DQUOTE) inQ = 1;
        else if (c === CH_SQUOTE) return Trim$(s.substring(0, i));
      }
      return Trim$(s);
    }
    function NormalizeOutPath$(p) {
      const t = Trim$(p);
      return t.length >= 2 && t.substring(0, 2) === ".\\" ? t.substring(2) : t;
    }
    function JoinPath$(dir, name) {
      if (DirOf$(name).length > 0 || dir.length === 0) return name;
      return dir + name;
    }
    // 行に分ける。行の後ろの改行はいくつ続いても全部飛ばす（空行は出てこない。元のとおり）
    function* linesSkippingBlank(text) {
      const n = text.length;
      let i = 0;
      while (i < n) {
        const start = i;
        while (i < n && text.charCodeAt(i) !== CH_NL && text.charCodeAt(i) !== CH_CR) i++;
        const line = text.substring(start, i);
        while (i < n && (text.charCodeAt(i) === CH_NL || text.charCodeAt(i) === CH_CR)) i++;
        yield line;
      }
    }

    function ParseProject(pjPath) {
      gSources = [];
      gAbcSources = [];
      gOutExe = "";
      gPlatform = 0;
      gProjDir = DirOf$(pjPath);
      gProjName = FileNameOnly$(BaseName$(pjPath));
      const text = LoadTextFile$(pjPath);
      if (text === "" && !FileExists(pjPath)) return 0;
      let inSource = 0;
      for (const raw of linesSkippingBlank(text)) {
        const oneLine = StripCommentPj$(raw);
        if (oneLine === "") continue;
        if (oneLine[0] === "#") {
          if (Lower$(oneLine) === "#source") {
            inSource = 1;
            continue;
          }
          inSource = 0;
          const eq = oneLine.indexOf("=") + 1;
          if (eq > 1) {
            const k = Lower$(Trim$(oneLine.substring(0, eq - 1)));
            const value = Trim$(oneLine.substring(eq));
            if (k === "#output_release") {
              gOutExe = NormalizeOutPath$(value);
            } else if (k === "#platform") {
              if (value === "32") gPlatform = 32;
              else { Print("bad platform: " + value); return 0; }
            } else if (k === "#name") {
              if (value !== "") gProjName = value;
            } else if (k === "#abc_source") {
              // abc でビルドするときだけ使うソース（ActBa64 は読まない）
              if (gAbcSources.length >= MAX_SOURCES) { Print("too many #ABC_SOURCE files"); return 0; }
              gAbcSources.push(value);
            }
          }
        } else if (inSource) {
          if (gSources.length >= MAX_SOURCES) { Print("too many #SOURCE files"); return 0; }
          gSources.push(oneLine);
        }
      }
      if (gSources.length <= 0) { Print("no #SOURCE in " + pjPath); return 0; }
      // #ABC_SOURCE のファイルは #SOURCE の前につなげる（ソースの終わりにはメインの処理があるので、その後ろに関数を置かない）
      if (gSources.length + gAbcSources.length > MAX_SOURCES) { Print("too many #SOURCE files"); return 0; }
      gSources = gAbcSources.concat(gSources);
      if (gOutExe === "") gOutExe = gProjName + ".exe";
      if (gPlatform === 0) gPlatform = 32;
      gOutExe = JoinPath$(gProjDir, gOutExe);
      return 1;
    }

    function TextHasInclude(text) {
      for (const raw of linesSkippingBlank(text)) {
        if (Lower$(Trim$(StripCommentPj$(raw))).substring(0, 8) === "#include") return 1;
      }
      return 0;
    }
    const FindIncSeen = p => (gIncSeen.some(s => Lower$(s) === Lower$(p)) ? 1 : 0);
    function MarkIncSeen(p) {
      if (gIncSeen.length >= MAX_INCLUDES) { Print("too many includes"); return 0; }
      gIncSeen.push(p);
      return 1;
    }
    function ResolveIncludePath$(currentFile, inc) {
      let full = Trim$(inc);
      if (full.indexOf(":") < 0 && full[0] !== "\\" && full[0] !== "/") full = DirOf$(currentFile) + full;
      return full;
    }
    function LineIsIncludeDir(s) {
      let i = 0;
      const n = s.length;
      while (i < n && (s.charCodeAt(i) === CH_SP || s.charCodeAt(i) === CH_TAB)) i++;
      if (i >= n || s.charCodeAt(i) !== CH_HASH) return 0;
      i++;
      if (i + 7 > n) return 0;
      for (let k = 0; k < 7; k++) if (toLower(s.charCodeAt(i + k)) !== "include".charCodeAt(k)) return 0;
      return 1;
    }

    // #include を展開して足す。同じパスは 1 度だけ（2 度目は何も足さない）。失敗は gExpandOk = 0
    function ExpandFileInto(out, path) {
      if (gExpandOk === 0) return 0;
      if (FindIncSeen(path)) return 1;
      if (!MarkIncSeen(path)) { gExpandOk = 0; return 0; }
      if (!FileExists(path)) {
        Print("cannot include: " + path);
        gExpandOk = 0;
        return 0;
      }
      for (let line of linesSkippingBlank(LoadTextFile$(path))) {
        if (line.length >= 512) line = line.substring(0, 511);
        if (LineIsIncludeDir(line)) {
          const q1 = line.indexOf('"') + 1;
          const q2 = q1 > 0 ? line.indexOf('"', q1) + 1 : 0;
          if (q1 === 0 || q2 <= q1) {
            Print("bad #include: " + line);
            gExpandOk = 0;
            return 0;
          }
          if (!ExpandFileInto(out, ResolveIncludePath$(path, line.substring(q1, q2 - 1)))) return 0;
          if (gExpandOk === 0) return 0;
        } else {
          out.s += line + "\r\n";
        }
      }
      return 1;
    }
    function ExpandFile$(path) {
      const sb = { s: "" };
      if (!ExpandFileInto(sb, path) || gExpandOk === 0) return "";
      return cstr(sb.s);
    }

    function AppendSourceChunk(srcName) {
      const srcPath = JoinPath$(gProjDir, srcName);
      if (!FileExists(srcPath)) {
        Print("missing source: " + srcPath);
        return 0;
      }
      // もう展開したソースは飛ばす（1 度だけ）
      if (FindIncSeen(srcPath)) return 1;
      const sb = { s: "' ---- " + srcName + " ----\r\n" };
      const ok = ExpandFileInto(sb, srcPath);
      gCombine += sb.s;
      return ok && gExpandOk ? 1 : 0;
    }

    function CombineSources() {
      gCombine = "";
      gIncSeen = [];
      gExpandOk = 1;
      gCombinedAbp = "";
      // Include/default を先頭に（ソースに #include を書かなくてよい）
      const idx = DefaultIncludeIdx$();
      if (idx !== "") {
        const sb = { s: "' ---- Include/default ----\r\n" };
        const ok = ExpandFileInto(sb, idx);
        gCombine += sb.s;
        if (!ok || gExpandOk === 0) return 0;
      }
      for (const s of gSources) if (!AppendSourceChunk(s)) return 0;
      if (gExpandOk === 0) return 0;
      gCombinedAbp = JoinPath$(gProjDir, gProjName + "_combined.abp");
      write(gCombinedAbp, toBytes(gCombine));
      return 1;
    }

    // 単独の .abp: default と #include を展開した .tmp を作る
    function PrepareAbp(abpPath) {
      gPreparedAbp = "";
      if (!FileExists(abpPath)) {
        Print("missing: " + abpPath);
        return 0;
      }
      gIncSeen = [];
      gExpandOk = 1;
      let defaults = "";
      // *_combined.abp は CombineSources で default を入れてある
      if (Lower$(abpPath).indexOf("_combined.abp") < 0) {
        const idx = DefaultIncludeIdx$();
        if (idx !== "") {
          defaults = ExpandFile$(idx);
          if (gExpandOk === 0) return 0;
        }
      }
      const text = LoadTextFile$(abpPath);
      const hasInc = TextHasInclude(text);
      if (!hasInc && defaults === "") {
        gPreparedAbp = abpPath;
        return 1;
      }
      let expanded;
      if (hasInc) {
        expanded = ExpandFile$(abpPath);
        if (gExpandOk === 0) return 0;
      } else {
        expanded = text;
      }
      const expPath = BaseName$(abpPath) + ".tmp";
      write(expPath, toBytes(defaults + expanded));
      Print("include: " + abpPath + " -> " + expPath);
      gPreparedAbp = expPath;
      return 1;
    }

    // abc → abassembler → ablinker（元は子プロセス。出力はそのツールの表示として log に入れる）
    function BuildOne(abpPath, exePath) {
      if (!PrepareAbp(abpPath)) {
        Print("error: prepare/include failed for: " + abpPath);
        return null;
      }
      const srcPath = gPreparedAbp;
      const base = BaseName$(srcPath);
      const asmPath = base + ".asm", objPath = base + ".obj";
      Print("abpc: " + abpPath + " -> " + exePath);

      Print(">> abc.exe " + srcPath + " " + asmPath);
      const a = tools.createAbc().run(view, srcPath, asmPath);
      for (const l of a.log) if (!l.startsWith("time:")) Print(l);
      if (!a.asm) {
        Print("error: abc produced no .asm (compile failed or silent exit)");
        return null;
      }
      write(asmPath, a.asm);

      Print(">> abassembler.exe " + asmPath + " " + objPath);
      let o;
      try { o = tools.assemble(a.asm); } catch (e) {
        if (!(e instanceof tools.AsmError)) throw e;
        for (const l of e.log) Print(l);
        Print("error: abassembler produced no .obj (assemble failed)");
        return null;
      }
      Print("OK: " + asmPath + " -> " + objPath);
      for (const l of o.log) Print(l);
      write(objPath, o.bytes);

      Print(">> ablinker.exe " + objPath + " " + exePath);
      let x;
      try { x = tools.link(o.bytes); } catch (e) {
        if (!(e instanceof tools.LinkError)) throw e;
        for (const l of e.log) Print(l);
        Print("error: ablinker produced no .exe (link failed)");
        return null;
      }
      for (const l of x.log) Print(l);
      write(exePath, x.bytes);
      Print("OK: " + abpPath + " -> " + exePath);
      return x.bytes;
    }

    // ===== メイン（abpc <abp|pj>）=====
    let exe = null;
    if (/\.pj$/i.test(inName)) {
      if (ParseProject(inName)) {
        Print("project: " + inName);
        Print("  sources: " + gSources.length);
        for (const s of gSources) Print("    " + s);
        Print("  output: " + gOutExe);
        if (CombineSources()) exe = BuildOne(gCombinedAbp, gOutExe);
      }
    } else {
      exe = BuildOne(inName, BaseName$(inName) + ".exe");
    }
    return { exe, files, log };
  }

  const api = { abpc };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else Object.assign(root, api);
})(this);
