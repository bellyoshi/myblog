// ablinker.js — ablinker.abp（COFF の .obj から 32 ビットの PE exe を作るリンカー）を JavaScript に移したもの
// link(objBytes) は { bytes: Uint8Array（exe の中身）, log: 文字列の配列 } を返す。
// 元のツールが Print して End するところでは LinkError を投げる（e.log にそこまでの出力が入る）。
//
// 元のソースとの対応:
//   gRdLong + ReadDwordAt/ReadWordAt → DataView の getInt32 / getUint16
//   PutDword/PutWord                → DataView の setInt32 / setUint16
//   HeapAlloc(…, 8, n)（ゼロ埋め）   → new Uint8Array(n)
//   Long の 32 ビット計算           → 必要なところで | 0
(function (root) {
  "use strict";

  class LinkError extends Error {}

  // ----- 定数（coff.abp / pe.abp / ablinker.abp の Const） -----
  const IMAGE_BASE = 0x00400000;
  const TEXT_RVA = 0x00001000;
  const SECTION_ALIGN = 0x1000;
  const FILE_ALIGN = 0x200;
  const SIZEOF_HEADERS = 0x400;
  const E_LFANEW = 0x80;
  const MAX_IMPORTS = 32;
  const MAX_SECTIONS = 17;
  const IMAGE_SUBSYSTEM_WINDOWS_CUI = 3;
  const IMAGE_SCN_CNT_CODE = 0x00000020;
  const IMAGE_SCN_CNT_INITIALIZED_DATA = 0x00000040;
  const IMAGE_SCN_MEM_EXECUTE = 0x20000000;
  const IMAGE_SCN_MEM_READ = 0x40000000;
  const IMAGE_SCN_MEM_WRITE = 0x80000000 | 0;

  const IMAGE_FILE_MACHINE_I386 = 0x014C;
  const IMAGE_REL_I386_DIR32 = 6;
  const IMAGE_REL_I386_REL32 = 0x14;
  const IMAGE_SYM_UNDEFINED = 0;
  const SIZEOF_COFF_HEADER = 20;
  const SIZEOF_SECTION_HEADER = 40;
  const SIZEOF_COFF_RELOCATION = 10;
  const SIZEOF_COFF_SYMBOL = 18;

  const IMAGE_DOS_SIGNATURE = 0x5A4D;
  const IMAGE_NT_SIGNATURE = 0x00004550;
  const IMAGE_NT_OPTIONAL_HDR32_MAGIC = 0x10B;
  const IMAGE_FILE_RELOCS_STRIPPED = 0x0001;
  const IMAGE_FILE_EXECUTABLE_IMAGE = 0x0002;
  const IMAGE_FILE_32BIT_MACHINE = 0x0100;
  const SIZEOF_OPTIONAL_HEADER32 = 224;
  const SIZEOF_IMPORT_DESCRIPTOR = 20;

  // ----- バイト列の小道具 -----
  const dv = buf => new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const AlignUp = (v, a) => ((v + a - 1) & ~(a - 1));
  // lstrcpy(VarPtr(buf[off]), s)：ASCII の文字列と終わりの 0 を書く
  function putStr(buf, off, s) {
    for (let i = 0; i < s.length; i++) buf[off + i] = s.charCodeAt(i) & 0xFF;
    buf[off + s.length] = 0;
  }
  // MakeStr(VarPtr(buf[off]))：0 までを文字列にする
  function makeStr(buf, off, max) {
    let s = "";
    const end = max === undefined ? buf.length : Math.min(buf.length, off + max);
    for (let i = off; i < end && buf[i] !== 0; i++) s += String.fromCharCode(buf[i]);
    return s;
  }

  function WriteDosStub(buf) {
    buf.set([0x0E, 0x1F, 0xBA, 0x0E, 0x00, 0xB4, 0x09, 0xCD, 0x21, 0xB8, 0x01, 0x4C, 0xCD, 0x21], 0x40);
    putStr(buf, 0x4E, "This program cannot be run in DOS mode.");
    buf[0x75] = 0x0D;
    buf[0x76] = 0x0A;
    buf[0x77] = 0x24;
  }

  // _ExitProcess@4 -> ExitProcess
  function Undecorate(sym) {
    let s = sym;
    if (s.length > 0 && s[0] === "_") s = s.substring(1);
    const i = s.indexOf("@");
    if (i >= 0) s = s.substring(0, i);
    return s;
  }

  // 知らないシンボルを kernel32 に落とさない（偽の import を防ぐ）
  const KNOWN_APIS = new Set([
    "ExitProcess", "GetCommandLineA", "lstrlenA", "lstrcpyA", "lstrcatA", "lstrcmpA",
    "GetProcessHeap", "HeapAlloc", "HeapFree", "GetStdHandle", "WriteFile", "ReadFile",
    "CreateFileA", "CloseHandle", "GetFileSize", "GetFileAttributesA", "DeleteFileA",
    "GetModuleFileNameA", "CreateProcessA", "WaitForSingleObject", "GetTickCount",
    "GetModuleHandleA", "MessageBoxA", "MessageBoxW", "wsprintfA", "CreateWindowExA",
    "DefWindowProcA", "SendMessageA", "GetDlgItem", "DestroyWindow", "LoadIconA",
    "LoadCursorA", "RegisterClassExA", "EnableWindow", "GetWindow", "PostMessageA",
    "PostQuitMessage", "GetMessageA", "TranslateMessage", "DispatchMessageA",
    "CreateFontA", "CreateSolidBrush", "GetSysColor", "DeleteObject",
  ]);
  const IsKnownApi = name => KNOWN_APIS.has(name);

  const USER32 = new Set([
    "MessageBoxA", "MessageBoxW", "wsprintfA", "CreateWindowExA", "DefWindowProcA", "SendMessageA",
    "GetDlgItem", "DestroyWindow", "LoadIconA", "LoadCursorA", "RegisterClassExA", "EnableWindow",
    "GetWindow", "PostMessageA", "PostQuitMessage", "GetMessageA", "TranslateMessage",
    "DispatchMessageA", "GetSysColor",
  ]);
  const GDI32 = new Set(["CreateFontA", "CreateSolidBrush", "DeleteObject"]);
  function LookupDll(funcName) {
    if (USER32.has(funcName)) return "user32.dll";
    if (GDI32.has(funcName)) return "gdi32.dll";
    return "kernel32.dll";
  }

  function link(obj) {
    const log = [];
    const Print = s => log.push(s);
    const fail = msg => { Print(msg); const e = new LinkError(msg); e.log = log; throw e; };

    // ----- インポート表 / PE レイアウト（元はモジュール変数） -----
    let impFunc = [], impDll = [];
    const impIatRva = [], impThunkRva = [];
    let dllName = [];
    const dllFirst = [], dllCount = [];
    let idtOff = 0, idtSize = 0, iatStart = 0, iatSize = 0;
    const iltOff = [], iatOff = [], dllNameOff = [], hintOff = [];
    let idataVirt = 0, idataRaw = 0;
    const secRva = new Array(MAX_SECTIONS).fill(0);
    let entryRva = TEXT_RVA, textVirt = 0, textRaw = 0;
    let dataVirt = 0, dataRaw = 0, dataRva = 0, idataRva = 0, hasData = 0;
    const subsystem = IMAGE_SUBSYSTEM_WINDOWS_CUI;
    let nPeSections = 0;

    const FindImport = name => impFunc.indexOf(name);
    const FindDll = name => dllName.indexOf(name);

    function AddImport(funcName) {
      if (FindImport(funcName) >= 0) return;
      if (!IsKnownApi(funcName)) fail("unresolved external: " + funcName);
      if (impFunc.length >= MAX_IMPORTS) fail("too many imports");
      impFunc.push(funcName);
      impDll.push(LookupDll(funcName));
    }

    // DLL ごとにまとめ直す（見つかった DLL の順、その中は元の順）
    function RebuildDllGroups() {
      dllName = [];
      for (const d of impDll) if (FindDll(d) < 0) dllName.push(d);
      const newFunc = [], newDll = [];
      dllName.forEach((d, k) => {
        dllFirst[k] = newFunc.length;
        dllCount[k] = 0;
        for (let i = 0; i < impFunc.length; i++) {
          if (impDll[i] === d) { newFunc.push(impFunc[i]); newDll.push(impDll[i]); dllCount[k]++; }
        }
      });
      impFunc = newFunc;
      impDll = newDll;
    }

    // .idata のレイアウトを計算して、バイト列を組み立てる
    function BuildAutoIdata() {
      const nDlls = impFunc.length > 0 ? dllName.length : 0;
      idtOff = 0;
      idtSize = (nDlls + 1) * SIZEOF_IMPORT_DESCRIPTOR;
      let pos = idtSize;
      if (nDlls > 0) {
        for (let d = 0; d < nDlls; d++) { iltOff[d] = pos; pos += 4 * (dllCount[d] + 1); }
        iatStart = pos;
        iatSize = 0;
        for (let d = 0; d < nDlls; d++) {
          iatOff[d] = pos;
          iatSize += 4 * (dllCount[d] + 1);
          pos += 4 * (dllCount[d] + 1);
        }
        for (let d = 0; d < nDlls; d++) {
          pos = AlignUp(pos, 2);
          dllNameOff[d] = pos;
          pos += dllName[d].length + 1;
        }
        let imp = 0;
        for (let d = 0; d < nDlls; d++) {
          for (let k = 0; k < dllCount[d]; k++) {
            pos = AlignUp(pos, 2);
            hintOff[imp] = pos;
            pos += 2 + impFunc[imp].length + 1;
            imp++;
          }
        }
        pos = AlignUp(pos, 4);
        imp = 0;
        for (let d = 0; d < nDlls; d++) {
          for (let k = 0; k < dllCount[d]; k++) {
            impIatRva[imp] = idataRva + iatOff[d] + k * 4;
            impThunkRva[imp] = idataRva + pos;   // jmp dword ptr [IAT] の 6 バイト（8 バイトずつ）
            pos += 8;
            imp++;
          }
        }
      } else {
        iatStart = 0;
        iatSize = 0;
      }

      idataVirt = pos;
      idataRaw = AlignUp(idataVirt, FILE_ALIGN);
      if (idataRaw < FILE_ALIGN) idataRaw = FILE_ALIGN;

      const p = new Uint8Array(idataRaw);
      const v = dv(p);
      // IDT
      for (let d = 0; d < nDlls; d++) {
        const at = idtOff + d * SIZEOF_IMPORT_DESCRIPTOR;
        v.setInt32(at + 0, idataRva + iltOff[d], true);
        v.setInt32(at + 4, 0, true);
        v.setInt32(at + 8, 0, true);
        v.setInt32(at + 12, idataRva + dllNameOff[d], true);
        v.setInt32(at + 16, idataRva + iatOff[d], true);
      }
      // ILT / IAT / 名前 / サンク
      let imp = 0;
      for (let d = 0; d < nDlls; d++) {
        for (let k = 0; k < dllCount[d]; k++) {
          v.setInt32(iltOff[d] + k * 4, idataRva + hintOff[imp], true);
          v.setInt32(iatOff[d] + k * 4, idataRva + hintOff[imp], true);
          imp++;
        }
      }
      for (let d = 0; d < nDlls; d++) putStr(p, dllNameOff[d], dllName[d]);
      imp = 0;
      for (let d = 0; d < nDlls; d++) {
        for (let k = 0; k < dllCount[d]; k++) {
          v.setUint16(hintOff[imp], 0, true);
          putStr(p, hintOff[imp] + 2, impFunc[imp]);
          const t = impThunkRva[imp] - idataRva;
          p[t] = 0xFF;
          p[t + 1] = 0x25;
          v.setInt32(t + 2, IMAGE_BASE + impIatRva[imp], true);
          imp++;
        }
      }
      return p;
    }

    function BuildPeHeaders() {
      const buf = new Uint8Array(SIZEOF_HEADERS);
      const v = dv(buf);
      const W = (off, x) => v.setUint16(off, x & 0xFFFF, true);
      const D = (off, x) => v.setInt32(off, x | 0, true);

      W(0, IMAGE_DOS_SIGNATURE);
      W(2, 0x90);
      W(4, 3);
      W(8, 4);
      W(12, 0xFFFF);
      W(16, 0xB8);
      W(24, 0x40);
      D(60, E_LFANEW);
      WriteDosStub(buf);

      D(E_LFANEW, IMAGE_NT_SIGNATURE);
      W(E_LFANEW + 4, IMAGE_FILE_MACHINE_I386);
      W(E_LFANEW + 6, nPeSections);
      D(E_LFANEW + 8, 0);
      D(E_LFANEW + 12, 0);
      D(E_LFANEW + 16, 0);
      W(E_LFANEW + 20, SIZEOF_OPTIONAL_HEADER32);
      W(E_LFANEW + 22, IMAGE_FILE_RELOCS_STRIPPED | IMAGE_FILE_EXECUTABLE_IMAGE | IMAGE_FILE_32BIT_MACHINE);

      const opt = E_LFANEW + 24;
      W(opt + 0, IMAGE_NT_OPTIONAL_HDR32_MAGIC);
      buf[opt + 2] = 1;
      buf[opt + 3] = 0;
      D(opt + 4, textRaw);
      D(opt + 8, dataRaw + idataRaw);
      D(opt + 12, 0);
      D(opt + 16, entryRva);
      D(opt + 20, TEXT_RVA);
      D(opt + 24, hasData ? dataRva : 0);
      D(opt + 28, IMAGE_BASE);
      D(opt + 32, SECTION_ALIGN);
      D(opt + 36, FILE_ALIGN);
      W(opt + 40, 4);
      W(opt + 42, 0);
      W(opt + 44, 0);
      W(opt + 46, 0);
      W(opt + 48, 4);
      W(opt + 50, 0);
      D(opt + 52, 0);
      D(opt + 56, idataRva + AlignUp(idataVirt, SECTION_ALIGN));
      D(opt + 60, SIZEOF_HEADERS);
      D(opt + 64, 0);
      W(opt + 68, subsystem);
      W(opt + 70, 0);
      D(opt + 72, 0x100000);
      D(opt + 76, 0x1000);
      D(opt + 80, 0x100000);
      D(opt + 84, 0x1000);
      D(opt + 88, 0);
      D(opt + 92, 16);
      D(opt + 96 + 8, idataRva + idtOff);        // DataDirectory[1] = import
      D(opt + 96 + 12, idtSize);
      D(opt + 96 + 96, idataRva + iatStart);     // DataDirectory[12] = IAT
      D(opt + 96 + 100, iatSize);

      const textChars = IMAGE_SCN_CNT_CODE | IMAGE_SCN_MEM_EXECUTE | IMAGE_SCN_MEM_READ;
      const dataChars = IMAGE_SCN_CNT_INITIALIZED_DATA | IMAGE_SCN_MEM_READ | IMAGE_SCN_MEM_WRITE;
      let sect = opt + SIZEOF_OPTIONAL_HEADER32;
      let fileOff = SIZEOF_HEADERS;
      const section = (name, virt, rva, raw, chars) => {
        putStr(buf, sect, name);
        D(sect + 8, virt);
        D(sect + 12, rva);
        D(sect + 16, raw);
        D(sect + 20, fileOff);
        D(sect + 36, chars);
        fileOff += raw;
        sect += SIZEOF_SECTION_HEADER;
      };
      section(".text", textVirt, TEXT_RVA, textRaw, textChars);
      if (hasData) section(".data", dataVirt, dataRva, dataRaw, dataChars);
      section(".idata", idataVirt, idataRva, idataRaw, textChars);   // 元のツールどおり .idata も textChars
      return buf;
    }

    // ===== メイン =====
    const ov = dv(obj);
    const objSize = obj.length;
    const rd32 = off => ov.getInt32(off, true);
    const rd16 = off => ov.getUint16(off, true);

    if (objSize < SIZEOF_COFF_HEADER) fail("obj too small");
    if (obj[0] !== 0x4C || obj[1] !== 1) fail("not i386 COFF");

    const sectOff = SIZEOF_COFF_HEADER + obj[16] + obj[17] * 256;
    const nSect = obj[2] + obj[3] * 256;
    const symTabOff = rd32(8);
    const nSyms = rd32(12);
    let textSectIdx = -1, dataSectIdx = -1;
    let textRawPtr = 0, textRawSize = 0, textRelPtr = 0, textRelCount = 0;
    let dataRawPtr = 0, dataRawSize = 0;

    for (let i = 0; i < nSect; i++) {
      const off = sectOff + i * SIZEOF_SECTION_HEADER;
      const nm = makeStr(obj, off, 5);
      if (nm === ".text") {
        textSectIdx = i;
        textRawSize = rd32(off + 16);
        textRawPtr = rd32(off + 20);
        textRelPtr = rd32(off + 24);
        textRelCount = rd16(off + 32);
      }
      if (nm === ".data") {
        dataSectIdx = i;
        dataRawSize = rd32(off + 16);
        dataRawPtr = rd32(off + 20);
      }
    }

    if (textSectIdx < 0 || textRawSize === 0) fail(".text not found");
    if (textRawPtr + textRawSize > objSize) fail(".text out of range");
    hasData = dataSectIdx >= 0 ? 1 : 0;

    textRaw = AlignUp(textRawSize, FILE_ALIGN);
    if (textRaw < FILE_ALIGN) textRaw = FILE_ALIGN;
    const codeBuf = new Uint8Array(textRaw);
    codeBuf.set(obj.subarray(textRawPtr, textRawPtr + textRawSize));
    textVirt = Math.max(textRawSize, 0x10);

    let dataBuf = null;
    if (hasData) {
      if (dataRawPtr + dataRawSize > objSize) fail(".data out of range");
      dataRaw = AlignUp(dataRawSize, FILE_ALIGN);
      if (dataRaw < FILE_ALIGN) dataRaw = FILE_ALIGN;
      dataBuf = new Uint8Array(dataRaw);
      dataBuf.set(obj.subarray(dataRawPtr, dataRawPtr + dataRawSize));
      dataVirt = Math.max(dataRawSize, 4);
    }

    // .text のすぐ後ろに .data / .idata の RVA を決める
    dataRva = AlignUp(TEXT_RVA + textVirt, SECTION_ALIGN);
    if (hasData) {
      idataRva = AlignUp(dataRva + dataVirt, SECTION_ALIGN);
    } else {
      idataRva = dataRva;
      dataRva = 0;
    }
    secRva[textSectIdx + 1] = TEXT_RVA;
    if (dataSectIdx >= 0) secRva[dataSectIdx + 1] = dataRva;

    const symOff = idx => symTabOff + idx * SIZEOF_COFF_SYMBOL;
    function GetCoffSymName(idx) {
      const off = symOff(idx);
      if (rd32(off) === 0) {
        const strTab = symTabOff + nSyms * SIZEOF_COFF_SYMBOL;
        return makeStr(obj, strTab + rd32(off + 4));
      }
      return makeStr(obj, off, 8);
    }

    // 再配置から未定義の EXTERNAL を集める -> インポート表
    const nRel = textRelCount;
    for (let j = 0; j < nRel; j++) {
      const relocSym = rd32(textRelPtr + j * SIZEOF_COFF_RELOCATION + 4);
      if (relocSym >= nSyms) fail("bad symbol index");
      if (rd16(symOff(relocSym) + 12) === IMAGE_SYM_UNDEFINED) {
        AddImport(Undecorate(GetCoffSymName(relocSym)));
      }
    }

    RebuildDllGroups();
    Print("imports: " + impFunc.length + "  dlls: " + dllName.length);
    for (let i = 0; i < impFunc.length; i++) Print("  " + impDll[i] + "!" + impFunc[i]);

    entryRva = TEXT_RVA;
    for (let i = 0; i < nSyms;) {
      const off = symOff(i);
      const mainName = GetCoffSymName(i);
      if (rd16(off + 12) === textSectIdx + 1 && (mainName === "_main" || mainName === "main")) {
        const symVal = rd32(off + 8);
        entryRva = (symVal + 4096) | 0;
        Print("entry: " + mainName + " val=" + symVal + " RVA=" + entryRva);
      }
      i += 1 + obj[off + 17];
    }

    nPeSections = hasData ? 3 : 2;
    const idataBuf = BuildAutoIdata();

    // 再配置を当てる
    const cv = dv(codeBuf);
    for (let j = 0; j < nRel; j++) {
      const off = textRelPtr + j * SIZEOF_COFF_RELOCATION;
      const relocVa = rd32(off);
      const relocSym = rd32(off + 4);
      const relocType = rd16(off + 8);
      const so = symOff(relocSym);
      const symSec = rd16(so + 12);
      const symVal = rd32(so + 8);
      let targetAddr;
      if (symSec === IMAGE_SYM_UNDEFINED) {
        const funcName = Undecorate(GetCoffSymName(relocSym));
        const impIdx = FindImport(funcName);
        if (impIdx < 0) fail("unresolved: " + funcName);
        targetAddr = IMAGE_BASE + (relocType === IMAGE_REL_I386_DIR32 ? impIatRva[impIdx] : impThunkRva[impIdx]);
      } else if (symSec >= 1 && symSec <= nSect) {
        if (secRva[symSec] === 0) fail("unmapped section " + symSec);
        targetAddr = IMAGE_BASE + secRva[symSec] + symVal;
      } else {
        fail("bad section " + symSec);
      }
      // ApplyRelocPtr
      if (relocType === IMAGE_REL_I386_REL32) {
        cv.setInt32(relocVa, (targetAddr - (IMAGE_BASE + TEXT_RVA + relocVa + 4)) | 0, true);
      } else if (relocType === IMAGE_REL_I386_DIR32) {
        cv.setInt32(relocVa, (cv.getInt32(relocVa, true) + targetAddr) | 0, true);
      }
    }

    const outSize = SIZEOF_HEADERS + textRaw + dataRaw + idataRaw;
    Print("calloc out size=" + outSize);
    Print("out alloc ok");
    const hdr = BuildPeHeaders();
    Print("headers ok");

    // ヘッダー → .text → .data → .idata の順に並べる（元は WriteFile を 4 回）
    const bytes = new Uint8Array(outSize);
    let at = 0;
    for (const part of [hdr, codeBuf, dataBuf, idataBuf]) {
      if (part) { bytes.set(part, at); at += part.length; }
    }
    Print("size=" + outSize + " sections=" + nPeSections);
    return { bytes, log };
  }

  const api = { link, LinkError };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else Object.assign(root, api);
})(this);
