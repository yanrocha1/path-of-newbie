/**
 * Isolated worker process that loads PoB2's official lua51.dll via koffi.
 * Supports both Electron utilityProcess (process.parentPort) and Node child_process.fork (process.send).
 * Kept self-contained (one relative import besides the types) so both electron-vite and raw Node 24 can execute it.
 */
import fs from 'node:fs'
import path from 'node:path'
import koffi from 'koffi'
// With its extension, so that raw Node finds it too.
import { loadWindowsProcess } from './pob-engine-windows-process.ts'
import type {
  Poe2EngineInfo,
  Poe2EngineMemorySnapshot,
  Poe2EngineRequest,
  Poe2EngineWorkerMessage
} from '../../../shared/poe2/engine'

type ParentPort = {
  on(event: 'message', listener: (event: { data: unknown }) => void): void
  postMessage(message: unknown): void
}

const parentPort = (process as NodeJS.Process & { parentPort?: ParentPort }).parentPort

function sendMsg(msg: Poe2EngineWorkerMessage): void {
  if (parentPort) {
    parentPort.postMessage(msg)
  } else if (typeof process.send === 'function') {
    process.send(msg)
  }
}

const { POB_ROOT, POB_SRC, POB_RUNTIME, POB_USER, POB_HARNESS } = process.env
if (!POB_ROOT || !POB_SRC || !POB_RUNTIME || !POB_USER || !POB_HARNESS) {
  sendMsg({ id: 0, ok: false, error: 'Missing required POB_* environment variables' })
  process.exit(1)
}
fs.mkdirSync(POB_USER, { recursive: true })

const windowsApi = process.platform === 'win32' ? loadWindowsProcess() : null

/** Past it Lua answers "not enough memory": a build out of the ordinary loses its numbers, and not the
 *  game or the PC its memory. */
const mostMemoryMB = Number(process.env.POB_MOST_MEMORY_MB)
if (windowsApi && !(mostMemoryMB > 0 && windowsApi.limitMemory(mostMemoryMB * 1024 * 1024))) {
  console.error('[poe2] the memory of the engine has no limit')
}
if (windowsApi && !windowsApi.endWith(process.ppid)) {
  console.error('[poe2] the engine may outlive the app')
}

function getMemorySnapshot(luaMemKB: number | null): Poe2EngineMemorySnapshot {
  const pmc = windowsApi?.readMemory() ?? null
  const mb = 1024 * 1024
  const heap = Number((process.memoryUsage().heapUsed / mb).toFixed(2))
  if (!pmc) {
    return {
      workingSetMB: Number((process.memoryUsage().rss / mb).toFixed(2)),
      peakWorkingSetMB: null,
      privateMB: null,
      nodeHeapUsedMB: heap,
      luaMemKB
    }
  }
  return {
    workingSetMB: Number((Number(pmc.WorkingSetSize) / mb).toFixed(2)),
    peakWorkingSetMB: Number((Number(pmc.PeakWorkingSetSize) / mb).toFixed(2)),
    privateMB: Number((Number(pmc.PrivateUsage) / mb).toFixed(2)),
    nodeHeapUsedMB: heap,
    luaMemKB
  }
}

const t0 = performance.now()
windowsApi?.setDllDirectory(POB_RUNTIME)
process.chdir(POB_SRC)

const LUA_DLL = path.join(POB_RUNTIME, 'lua51.dll')
const lua = koffi.load(LUA_DLL)
const luaL_newstate = lua.func('void* luaL_newstate()')
const luaL_openlibs = lua.func('void luaL_openlibs(void* L)')
const luaL_loadfile = lua.func('int luaL_loadfile(void* L, const char* filename)')
const lua_pcall = lua.func('int lua_pcall(void* L, int nargs, int nresults, int errfunc)')
const lua_tolstring = lua.func('void* lua_tolstring(void* L, int index, _Out_ uintptr* len)')
const lua_pushlstring = lua.func('void lua_pushlstring(void* L, const uint8_t* s, uintptr len)')
const lua_getfield = lua.func('void lua_getfield(void* L, int index, const char* k)')
const lua_setfield = lua.func('void lua_setfield(void* L, int index, const char* k)')
const lua_createtable = lua.func('void lua_createtable(void* L, int narr, int nrec)')
const lua_rawseti = lua.func('void lua_rawseti(void* L, int index, int n)')
const lua_settop = lua.func('void lua_settop(void* L, int index)')
const lua_close = lua.func('void lua_close(void* L)')
const LUA_GLOBALSINDEX = -10002

function readLuaString(state: unknown, idx: number): string | null {
  const lenOut = [0]
  const ptr = lua_tolstring(state, idx, lenOut)
  if (!ptr) {
    return null
  }
  const byteLen = Number(lenOut[0])
  if (byteLen === 0) {
    return ''
  }
  const bytes = koffi.decode(ptr, koffi.array('uint8', byteLen)) as Uint8Array
  return Buffer.from(bytes).toString('utf8')
}

function pushUtf8String(state: unknown, text: string): void {
  const buf = Buffer.from(text, 'utf8')
  lua_pushlstring(state, buf, buf.length)
}

const L = luaL_newstate()
if (!L) {
  sendMsg({ id: 0, ok: false, error: 'luaL_newstate returned null' })
  process.exit(1)
}
luaL_openlibs(L)
lua_createtable(L, 1, 0)
pushUtf8String(L, POB_HARNESS)
lua_rawseti(L, -2, 0)
lua_setfield(L, LUA_GLOBALSINDEX, 'arg')

function stopUnless(rc: number, step: string): void {
  if (rc !== 0) {
    sendMsg({ id: 0, ok: false, error: `${step}: ${readLuaString(L, -1) ?? '?'}` })
    lua_close(L)
    process.exit(1)
  }
}
stopUnless(luaL_loadfile(L, POB_HARNESS) as number, 'load')
stopUnless(lua_pcall(L, 0, 0, 0) as number, 'init')
const initMs = Number((performance.now() - t0).toFixed(1))

const numOrNull = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? v : null

function callLua(
  funcName: string,
  argText?: string
): { data: Record<string, unknown>; ms: number } {
  const tStart = performance.now()
  lua_settop(L, 0)
  lua_getfield(L, LUA_GLOBALSINDEX, funcName)
  if (argText !== undefined) {
    pushUtf8String(L, argText)
  }
  const callRc = lua_pcall(L, argText !== undefined ? 1 : 0, 1, 0) as number
  const ms = Number((performance.now() - tStart).toFixed(2))
  if (callRc !== 0) {
    const err = readLuaString(L, -1) ?? 'lua error'
    lua_settop(L, 0)
    throw new Error(err)
  }
  const raw = readLuaString(L, -1)
  lua_settop(L, 0)
  const data = (raw ? JSON.parse(raw) : {}) as Record<string, unknown>
  if (data.ok === false) {
    throw new Error(String(data.error ?? 'lua operation failed'))
  }
  return { data, ms }
}

const initInfo = callLua('api_info').data as unknown as Poe2EngineInfo
sendMsg({
  id: 0,
  ok: true,
  pid: process.pid,
  initMs,
  mem: getMemorySnapshot(initInfo.luaMemKB),
  info: initInfo,
  dll: LUA_DLL,
  koffi: koffi.version,
  node: process.version
})

const SIMPLE_OPS = {
  info: 'api_info',
  gc: 'api_gc',
  putAside: 'api_put_aside',
  takeBack: 'api_take_back',
  leafNodes: 'api_leaf_nodes',
  gemLevels: 'api_gem_levels',
  ascendancies: 'api_ascendancies',
  notCounted: 'api_not_counted',
  checkUp: 'api_check_up',
  asks: 'api_asks',
  sandboxCheck: 'api_sandbox_check',
  faultHang: 'api_fault_hang'
} as const

const PARAM_OPS = {
  selectPhase: 'api_select_phase',
  swapItem: 'api_swap_item',
  swapItems: 'api_swap_items',
  fitAttributes: 'api_fit_attributes',
  swapNode: 'api_swap_node',
  swapSupport: 'api_swap_support',
  modValues: 'api_mod_values',
  supportValues: 'api_support_values',
  nodeValues: 'api_node_values',
  measureNodeSwaps: 'api_measure_node_swaps',
  readPieces: 'api_read_pieces',
  pieceFacts: 'api_piece_facts',
  pieceAffixes: 'api_piece_affixes',
  pieceWishes: 'api_piece_wishes',
  anointValues: 'api_anoint_values',
  craftEffects: 'api_craft_effects',
  measureAscendancies: 'api_measure_ascendancies',
  measurePlans: 'api_measure_plans',
  planTexts: 'api_plan_texts',
  assumptionValues: 'api_assumption_values',
  flaskValues: 'api_flask_values',
  nodeEffects: 'api_node_effects',
  recalc: 'api_recalc'
} as const

/** Long enough for the next request of a series to come first. */
const IDLE_BEFORE_CLEANING_MS = 150
let cleaning: ReturnType<typeof setTimeout> | undefined

/** Cleans what the last request left while nobody waits for the next one, a little at a time: one that
 *  comes meanwhile never waits for all of it. */
function cleanWhenIdle(after = IDLE_BEFORE_CLEANING_MS): void {
  clearTimeout(cleaning)
  cleaning = setTimeout(() => {
    try {
      if (callLua('api_tidy_idle').data.more === true) {
        cleanWhenIdle(1)
      }
    } catch (error) {
      console.error('[poe2] the memory of the engine was not cleaned', error)
    }
  }, after)
}

function handleRequest(req: Poe2EngineRequest): void {
  try {
    if (req.op === 'shutdown') {
      sendMsg({ id: req.id, ok: true, ms: 0, mem: getMemorySnapshot(null), data: null })
      lua_close(L)
      process.exit(0)
    }
    if (req.op === 'faultCrash') {
      if (process.env.POB_ALLOW_FAULT_INJECTION !== '1') {
        throw new Error('fault injection disabled')
      }
      process.exit(139)
    }
    clearTimeout(cleaning)
    callLua('api_tidy')
    if (req.op === 'load') {
      if (req.cleanBefore) {
        callLua('api_gc')
      }
      const res = callLua('api_load', req.xml)
      const memKB = req.cleanAfter
        ? (numOrNull(callLua('api_gc').data.luaMemKB) ?? numOrNull(res.data.luaMemKB))
        : numOrNull(res.data.luaMemKB)
      sendMsg({
        id: req.id,
        ok: true,
        ms: res.ms,
        mem: getMemorySnapshot(memKB),
        data: { ...res.data, luaMemKB: memKB ?? res.data.luaMemKB }
      })
      return
    }
    const call =
      req.op in PARAM_OPS && 'params' in req
        ? callLua(PARAM_OPS[req.op as keyof typeof PARAM_OPS], JSON.stringify(req.params))
        : req.op in SIMPLE_OPS
          ? callLua(SIMPLE_OPS[req.op as keyof typeof SIMPLE_OPS])
          : callLua(req.op === 'undo' ? 'api_undo' : 'api_recalc')
    sendMsg({
      id: req.id,
      ok: true,
      ms: call.ms,
      mem: getMemorySnapshot(numOrNull(call.data.luaMemKB)),
      data: call.data
    })
  } catch (error) {
    sendMsg({
      id: req.id,
      ok: false,
      error: error instanceof Error ? error.message : String(error)
    })
  } finally {
    // From its end: a long one would be over that time by then, and the next in the series would wait.
    cleanWhenIdle()
  }
}

if (parentPort) {
  parentPort.on('message', (ev) => {
    if (ev?.data && typeof ev.data === 'object') {
      handleRequest(ev.data as Poe2EngineRequest)
    }
  })
} else {
  process.on('message', (msg) => {
    if (msg && typeof msg === 'object') {
      handleRequest(msg as Poe2EngineRequest)
    }
  })
  process.on('disconnect', () => {
    try {
      lua_close(L)
    } catch {
      // ignore on exit
    }
    process.exit(0)
  })
}
