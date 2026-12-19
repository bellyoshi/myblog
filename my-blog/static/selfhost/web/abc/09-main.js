  // ===== 09-main.js — abc.abp（Main）=====
  // abc <input.abp> [output.asm] の代わりに run(vfs, inPath) を呼ぶ。出力ファイルの代わりに asm のバイト列を返す
  function Main(inPath, outPath) {
    const tMain = AbcTick();
    let t0 = AbcTick();
    LoadFileToGlobal(inPath);
    const srcBuf = gLoadPtr;
    const srcSize = gLastLoadSize;
    let t1 = AbcTick();
    AbcTimePrint("main.load", t0, t1);
    if (srcBuf === null || srcSize <= 0) {
      Print("error: cannot open input: " + inPath);
      End();
    }
    Print("loaded bytes=" + Str$(srcSize));

    t0 = AbcTick();
    ExpandIncludesSub(srcBuf, srcSize, inPath, 0);
    t1 = AbcTick();
    AbcTimePrint("main.expand_includes", t0, t1);
    if (SbIsEmpty(gSbExpand)) {
      Print("error: #include expand failed for: " + inPath);
      End();
    }
    // Include/default（WinTypes など）を、ソースに書いていなくても先頭に入れる
    t0 = AbcTick();
    PrependDefaultIncludes();
    t1 = AbcTick();
    AbcTimePrint("main.prepend_default", t0, t1);
    if (ABC_TIME_DEBUG !== 0) Print("time: main.expand_bytes=" + Trim$(Str$(SbLen(gSbExpand))));
    t0 = AbcTick();
    const exp = gSbExpand.s;
    const expBytes = new Uint8Array(exp.length);
    for (let i = 0; i < exp.length; i++) expBytes[i] = exp.charCodeAt(i);
    if (!CompileBuffer(expBytes, expBytes.length)) {
      Print("error: compile failed for: " + inPath);
      End();
    }
    t1 = AbcTick();
    AbcTimePrint("main.compile_buffer", t0, t1);
    if (gCompileOk === 0 || SbLen(gSbOut) <= 0) {
      Print("error: compile produced no asm output for: " + inPath);
      End();
    }
    t0 = AbcTick();
    Print("OK: " + inPath + " -> " + outPath + " (" + Trim$(Str$(SbLen(gSbOut))) + " bytes)");
    t1 = AbcTick();
    AbcTimePrint("main.write", t0, t1);
    AbcTimePrint("main.total", tMain, t1);
  }

  // vfs.read(path) → Uint8Array か null。戻り値 { asm: Uint8Array か null, log: 文字列の配列 }
  function run(fileSystem, inPath, outPath) {
    vfs = fileSystem;
    log = [];
    try {
      Main(inPath, outPath || inPath.replace(/\.[^.\\/]*$/, "") + ".asm");
    } catch (e) {
      if (!(e instanceof AbcEnd)) throw e;
      return { asm: null, log };
    }
    const s = gSbOut.s;
    const asm = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) asm[i] = s.charCodeAt(i);
    return { asm, log };
  }

  return { run };
  }   // createAbc

  const api = { createAbc, AbcEnd };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else Object.assign(root, api);
})(this);
