  // ===== 02-globals.js — abcGlobals.abp（Const と Dim）=====
  // 配列は元の大きさで作り、String は ""、Long は 0 で始める（AB の Dim と同じ）

  const MAX_ARGS = 16;
  const MAX_LINE = 512;
  const MAX_VARS = 1024;
  const MAX_CONSTS = 256;
  const MAX_TYPES = 64;
  const MAX_TYPEDEFS = 64;
  const MAX_FIELDS = 256;
  const MAX_APIS = 24;
  const MAX_IF = 16;
  const MAX_LOOP = 16;
  const MAX_SELECT = 16;
  const MAX_PROCS = 512;
  const MAX_NAME_ARENA = 16384;

  const strs = n => new Array(n).fill("");
  const longs = n => new Array(n).fill(0);

  const gArgs = strs(MAX_ARGS);
  let gNArgs = 0;
  const gAsmArgs = strs(MAX_ARGS);
  const gSbData = SbNew();
  const gSbText = SbNew();
  const gSbProc = SbNew();
  const gSbRt = SbNew();
  const gSbOut = SbNew();
  const gSbTmp = SbNew();
  const gSbSaved = SbNew();
  const gSbExpand = SbNew();
  // FindType / TypeSizeOf 用の正規化バッファ（Lower$ のヒープを避ける）
  const gNormType = new Uint8Array(129);
  let gNormTypeLen = 0;
  let gStrCount = 0;
  let gUseMsgBox = 0;
  let gEmittedExit = 0;

  const gVarName = strs(MAX_VARS);
  const gVarOff = longs(MAX_VARS);
  const gVarSize = longs(MAX_VARS);
  const gVarCount = longs(MAX_VARS);
  const gVarIsPtr = longs(MAX_VARS);
  const gVarIsStr = longs(MAX_VARS);
  const gVarIsGlobal = longs(MAX_VARS);
  const gVarIsByRef = longs(MAX_VARS);
  const gVarTypeIdx = longs(MAX_VARS);
  let gNVars = 0;
  let gFrameSize = 0;
  let gLabelId = 0;
  const gIfElse = strs(MAX_IF);
  const gIfEnd = strs(MAX_IF);
  let gIfSp = 0;

  const gSelEnd = strs(MAX_SELECT);
  const gSelNext = strs(MAX_SELECT);
  const gSelStarted = longs(MAX_SELECT);
  const gSelSlotReady = longs(MAX_SELECT);
  let gSelSp = 0;

  const gConstName = strs(MAX_CONSTS);
  const gConstVal = longs(MAX_CONSTS);
  let gNConsts = 0;

  const gLoopTop = strs(MAX_LOOP);
  const gLoopCont = strs(MAX_LOOP);
  const gLoopEnd = strs(MAX_LOOP);
  const gLoopKind = longs(MAX_LOOP);
  const gForVar = strs(MAX_LOOP);
  const gForStep = strs(MAX_LOOP);
  let gLoopSp = 0;

  let gInProc = 0;
  let gProcName = "";
  let gProcIsFunc = 0;
  let gProcArgBytes = 0;
  let gRetOff = 0;
  let gSavedNVars = 0;
  let gSavedFrame = 0;
  // 保存するのはこの 8 つだけ（gVarTypeIdx は保存も復元もしない。元のとおり）
  const gSavedVarName = strs(MAX_VARS);
  const gSavedVarOff = longs(MAX_VARS);
  const gSavedVarSize = longs(MAX_VARS);
  const gSavedVarCount = longs(MAX_VARS);
  const gSavedVarIsPtr = longs(MAX_VARS);
  const gSavedVarIsStr = longs(MAX_VARS);
  const gSavedVarIsGlobal = longs(MAX_VARS);
  const gSavedVarIsByRef = longs(MAX_VARS);
  let gUseStringRt = 0;
  let gUseHostRt = 0;
  let gUseInput = 0;

  // Sub/Function のシグネチャ（ByRef 引数のビット。bit0 = 第 1 引数）
  const gSigName = strs(MAX_PROCS);
  const gSigByRef = longs(MAX_PROCS);
  let gNSigs = 0;

  // ユーザー定義 Type とフィールド
  const gTypeSize = longs(MAX_TYPES);
  const gTypeFirstField = longs(MAX_TYPES);
  const gTypeLastField = longs(MAX_TYPES);
  let gNTypes = 0;
  // 型名などの名前は MakeStr せずにバイトのアリーナへ
  const gNameArena = new Uint8Array(MAX_NAME_ARENA + 1);
  let gNameArenaUsed = 0;
  const gTypeNameOff = longs(MAX_TYPES);
  const gTypeNameLen = longs(MAX_TYPES);
  const gTypeDefNameOff = longs(MAX_TYPEDEFS);
  const gTypeDefNameLen = longs(MAX_TYPEDEFS);
  const gTypeDefTargetOff = longs(MAX_TYPEDEFS);
  const gTypeDefTargetLen = longs(MAX_TYPEDEFS);
  let gNTypeDefs = 0;
  const gFieldType = longs(MAX_FIELDS);
  const gFieldNameOff = longs(MAX_FIELDS);
  const gFieldNameLen = longs(MAX_FIELDS);
  const gFieldOff = longs(MAX_FIELDS);
  const gFieldSize = longs(MAX_FIELDS);
  const gFieldCount = longs(MAX_FIELDS);
  const gFieldIsPtr = longs(MAX_FIELDS);
  const gFieldElemSize = longs(MAX_FIELDS);
  const gFieldNext = longs(MAX_FIELDS);
  let gNFields = 0;
  let gInType = 0;
  let gCurType = 0;
  // EmitMemberAddr / EmitMemberLValue が最後に見つけたフィールド
  let gLastFieldIdx = 0;

  let gApiExternLines = "";
  const gIncludeStack = strs(16);

  let gExpandResult = "";
  let gCompileOk = 0;
  let gSrcLine = 0;
  let gSrcLineText = "";
  // EmitLValueAddr / メンバー代入の、最後の左辺のサイズ（バイト）
  let gLValueSize = 0;

  // abcTime.abp
  const ABC_TIME_DEBUG = 1;
  const AbcTick = () => GetTickCount();
  function AbcTimePrint(name, t0, t1) {
    if (ABC_TIME_DEBUG === 0) return;
    Print("time: " + name + "=" + Trim$(Str$(t1 - t0)) + "ms");
  }

