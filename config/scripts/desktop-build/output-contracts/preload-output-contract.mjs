import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import * as events from 'node:events'
import * as timers from 'node:timers'
import * as url from 'node:url'
import { runInNewContext } from 'node:vm'
import { verifySandboxPreloadImports } from './sandbox-preload-imports.mjs'

// poe2: the short list of what a page may call. The build must publish exactly this, no more, no less.
const ALLOWLIST_FILE = path.join(
  import.meta.dirname,
  '../../../../src/shared/poe2/preload-allowlist.ts'
)

/** Reads the list as text: importing it would need the whole app's module resolution. */
export async function readAllowedPreloadApi(source = fs.readFileSync(ALLOWLIST_FILE, 'utf8')) {
  const { default: ts } = await import('typescript-api')
  const file = ts.createSourceFile('preload-allowlist.ts', source, ts.ScriptTarget.Latest, true)
  const list = file.statements
    .filter(ts.isVariableStatement)
    .flatMap((statement) => [...statement.declarationList.declarations])
    .find((declaration) => declaration.name.getText() === 'POE2_ALLOWED_PRELOAD_API')?.initializer
  if (!list || !ts.isObjectLiteralExpression(list) || list.properties.length === 0) {
    throw new Error('Could not read POE2_ALLOWED_PRELOAD_API')
  }
  return Object.fromEntries(
    list.properties.map((property) => {
      const members = ts.isPropertyAssignment(property) && property.initializer
      if (
        !members ||
        !ts.isArrayLiteralExpression(members) ||
        !members.elements.every(ts.isStringLiteral)
      ) {
        throw new Error(`POE2_ALLOWED_PRELOAD_API must hold plain names: ${property.getText()}`)
      }
      return [property.name.text, members.elements.map((member) => member.text)]
    })
  )
}

function verifyExposedApi(exposed, allowed) {
  const names = (api) =>
    Object.entries(api ?? {}).flatMap(([namespace, members]) =>
      Object.keys(members).map((member) => `${namespace}.${member}`)
    )
  const api = exposed.get('api')
  const expected = Object.entries(allowed).flatMap(([namespace, members]) =>
    members.map((member) => `${namespace}.${member}`)
  )
  const found = names(api)
  const problems = [
    ...[...exposed.keys()].filter((name) => name !== 'api').map((name) => `extra global ${name}`),
    ...Object.keys(api ?? {})
      .filter((namespace) => !Object.hasOwn(allowed, namespace))
      .map((namespace) => `not in the list: ${namespace}`),
    ...found.filter((name) => !expected.includes(name)).map((name) => `not in the list: ${name}`),
    ...expected.filter((name) => !found.includes(name)).map((name) => `missing: ${name}`),
    ...found
      .filter((name) => {
        const [namespace, member] = name.split('.')
        // ui.hasNativeTitleBarOverlay is a flag. An object could carry calls the list does not name.
        return !['function', 'boolean'].includes(typeof api[namespace][member])
      })
      .map((name) => `not a function or a flag: ${name}`)
  ]
  if (problems.length > 0) {
    throw new Error(`Sandbox preload does not match the allowed API:\n  ${problems.join('\n  ')}`)
  }
  return found.length
}

export async function verifyPreloadSource(source, allowed) {
  const exposed = new Map()
  const calls = []
  const ipcRenderer = {
    invoke: async (channel, ...args) => {
      calls.push([channel, ...args])
      return { channel }
    },
    on: () => {},
    once: () => {},
    removeListener: () => {},
    send: () => {},
    sendSync: () => {}
  }
  const electron = {
    contextBridge: { exposeInMainWorld: (name, api) => exposed.set(name, api) },
    ipcRenderer,
    webUtils: { getPathForFile: () => '' }
  }
  const modules = new Map([
    ['electron', electron],
    ['electron/common', electron],
    ['electron/renderer', electron],
    ['events', events],
    ['node:events', events],
    ['timers', timers],
    ['node:timers', timers],
    ['url', url],
    ['node:url', url]
  ])
  const imports = await verifySandboxPreloadImports(source)
  const sandbox = {
    process: { contextIsolated: true, platform: process.platform, versions: {}, env: {}, argv: [] },
    require: (name) => {
      if (!modules.has(name)) {
        throw new Error(`Unsupported sandbox module: ${name}`)
      }
      return modules.get(name)
    },
    Buffer,
    TextEncoder,
    TextDecoder,
    console,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    window: { addEventListener: () => {} },
    document: { addEventListener: () => {} }
  }
  runInNewContext(source, sandbox, {
    filename: 'preload.cjs',
    timeout: 1000,
    contextCodeGeneration: { strings: false, wasm: false }
  })
  const api = exposed.get('api')
  // poe2: Orca proves app and orcaProfiles here; ours hides orcaProfiles, so prove app and our build.
  const members = verifyExposedApi(exposed, allowed ?? (await readAllowedPreloadApi()))
  for (const [call, channel] of [
    [() => api.app.getIdentity(), 'app:getIdentity'],
    [() => api.poe2Build.getCurrent(), 'poe2-build:get-current']
  ]) {
    const result = await call()
    if (result?.channel !== channel) {
      throw new Error(`Sandbox API did not return the ${String(channel)} bridge result`)
    }
  }
  if (JSON.stringify(calls) !== JSON.stringify([['app:getIdentity'], ['poe2-build:get-current']])) {
    throw new Error('Sandbox API invocation changed IPC channels or arguments')
  }
  return { imports, members }
}

export async function verifyPreloadOutput(root = process.cwd()) {
  const directory = path.join(root, 'out', 'preload')
  const scripts = fs
    .readdirSync(directory, { recursive: true })
    .filter((name) => /\.(?:c?js|mjs)$/.test(name))
  if (scripts.length !== 1 || scripts[0] !== 'index.js') {
    throw new Error(`Sandbox preload requires one complete artifact, found: ${scripts.join(', ')}`)
  }
  const result = await verifyPreloadSource(
    fs.readFileSync(path.join(directory, 'index.js'), 'utf8')
  )
  console.log(
    `Sandbox preload verified: index.js; imports=${result.imports.join(', ')}; allowed members=${result.members}`
  )
  return result
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  await verifyPreloadOutput()
}
