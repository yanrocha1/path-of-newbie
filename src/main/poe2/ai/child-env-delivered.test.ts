// poe2: what each AI program actually finds in its own environment, read by the opened process.
import {
  copyFileSync,
  existsSync,
  linkSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { runProcess, runProcessSync, spawnProcess } from '@orca/process-host'
import { aiProgramOf, fakeAiAllowed, type AiProgram } from '@orca/process-host/ai-child-env'
import { spawnNativeProcess } from '@orca/process-host/native-process-spawn'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { openClaudeStreamJsonConnection } from '../../claude/claude-stream-json-connection'
import { spawnCodexAppServerConnection } from '../../codex/app-server/codex-app-server-connection'
import { wslAwareSpawn } from '../../git/command-runner/host-routing/wsl-aware-spawn'
import { execLocalPreflightCommandOrThrow } from '../../ipc/preflight/preflight-command-exec'
import { buildWindowsHostInteractiveLoginSpawn } from '../../providers/shell-launch/windows/windows-interactive-login-spawn'
import { spawnSourceControlAgent } from '../../text-generation/execution/source-control-agent-launch'
import { spawnSuspendedChildInJob } from '../../windows/windows-job-suspended-child'
import {
  createWorkerThreadChildProcessTestEntry,
  createWorkerThreadChildProcessTestHost
} from '../../worker-thread-child-process/worker-thread-child-process-worker.test-fixtures'

const AIS: readonly AiProgram[] = ['claude', 'codex', 'opencode']
const onWindows = process.platform === 'win32'

const SECRETS: Record<string, string> = {
  ANTHROPIC_API_KEY: 'falsa-anthropic',
  ANTHROPIC_AUTH_TOKEN: 'falsa-auth',
  ANTHROPIC_BASE_URL: 'http://127.0.0.1:18998',
  ANTHROPIC_CUSTOM_HEADERS: 'x-api-key: falsa',
  CLAUDE_CODE_OAUTH_TOKEN: 'falsa-oauth',
  CLAUDE_CODE_USE_BEDROCK: '1',
  OPENAI_API_KEY: 'falsa-openai',
  OPENAI_BASE_URL: 'https://example.invalid',
  CODEX_API_KEY: 'falsa-codex',
  OPENCODE_API_KEY: 'falsa-opencode',
  OPENCODE_AUTH_CONTENT: '{"falsa":"chave"}',
  GEMINI_API_KEY: 'falsa-gemini',
  OPENROUTER_API_KEY: 'falsa-openrouter',
  CLOUDFLARE_API_TOKEN: 'falsa-cloudflare',
  AWS_SECRET_ACCESS_KEY: 'falsa-aws',
  GITHUB_TOKEN: 'falsa-github',
  NODE_OPTIONS: '--no-warnings',
  UM_NOME_QUALQUER: 'falsa-desconhecida'
}
const KEPT: Record<string, string> = {
  HTTPS_PROXY: 'http://127.0.0.1:18802',
  NO_PROXY: 'localhost'
}

let root: string
let count = 0

/** Every run writes its environment to a file of its own; the folder has a space and accents. */
function nextOutput(): string {
  count += 1
  return path.join(root, `saida ${count}.json`)
}

async function delivered(file: string): Promise<Record<string, string>> {
  await vi.waitFor(() => expect(existsSync(file)).toBe(true), { timeout: 8_000, interval: 25 })
  return JSON.parse(readFileSync(file, 'utf8')) as Record<string, string>
}

function expectClean(env: Record<string, string>): void {
  const names = new Set(Object.keys(env).map((name) => name.toUpperCase()))
  expect(Object.keys(SECRETS).filter((name) => names.has(name))).toEqual([])
  expect(Object.values(env).filter((value) => value.includes('falsa'))).toEqual([])
  expect(env).toMatchObject(KEPT)
  expect(env.NODE_EXTRA_CA_CERTS).toBe(path.join(root, 'certificado ação.pem'))
  expect(names.has('PATH')).toBe(true)
}

const exeOf = (ai: string): string => path.join(root, 'bin', onWindows ? `${ai}.exe` : ai)
const cmdOf = (ai: string): string => path.join(root, 'cmd', `${ai}.cmd`)
const dump = (): string => path.join(root, 'mostra.cjs')

beforeAll(() => {
  root = mkdtempSync(path.join(tmpdir(), 'José da Silva Ação '))
  mkdirSync(path.join(root, 'bin'))
  mkdirSync(path.join(root, 'cmd'))
  // Written whole and then renamed, so a reader never sees half a file.
  writeFileSync(
    dump(),
    `const fs=require('fs');const o=process.argv[2];fs.writeFileSync(o+'.p',JSON.stringify(process.env));fs.renameSync(o+'.p',o)`
  )
  // Stand-ins: this same Node under each AI's file name.
  for (const name of [...AIS, 'git']) {
    try {
      linkSync(process.execPath, exeOf(name))
    } catch {
      copyFileSync(process.execPath, exeOf(name))
    }
    // cmd.exe reads the file in the machine's code page, so the accented folder stays out of it.
    writeFileSync(cmdOf(name), `@"${process.execPath}" "%~dp0..\\mostra.cjs" %1\r\n`)
  }
})

afterAll(() => {
  rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
})

afterEach(() => {
  vi.unstubAllEnvs()
})

function poisonHost(): void {
  for (const [name, value] of Object.entries({ ...SECRETS, ...KEPT })) {
    vi.stubEnv(name, value)
  }
  vi.stubEnv('NODE_EXTRA_CA_CERTS', path.join(root, 'certificado ação.pem'))
}

describe('environment delivered to an opened AI program', () => {
  it.each(AIS)('%s: every way process-host opens it', async (ai) => {
    poisonHost()
    const spawned = nextOutput()
    spawnProcess({ program: exeOf(ai), args: [dump(), spawned] })
    expectClean(await delivered(spawned))

    // A caller that merged the whole Windows environment back in changes nothing.
    const merged = nextOutput()
    await runProcess({ program: exeOf(ai), args: [dump(), merged], env: { ...process.env } })
    expectClean(await delivered(merged))

    const sync = nextOutput()
    runProcessSync({ program: exeOf(ai), args: [dump(), sync] })
    expectClean(await delivered(sync))

    const direct = nextOutput()
    spawnNativeProcess(exeOf(ai), [dump(), direct], { env: process.env, windowsHide: true })
    expectClean(await delivered(direct))

    const text = nextOutput()
    wslAwareSpawn(exeOf(ai), [dump(), text], { env: process.env })
    expectClean(await delivered(text))

    const probe = nextOutput()
    await execLocalPreflightCommandOrThrow(exeOf(ai), [dump(), probe], { env: process.env })
    expectClean(await delivered(probe))
  })

  it.runIf(onWindows).each(AIS)('%s: a .cmd launcher and the login window', async (ai) => {
    poisonHost()
    const shim = nextOutput()
    await runProcess({ program: cmdOf(ai), args: [shim] })
    expectClean(await delivered(shim))

    // The real login wrapper opens a visible window, so only its inner PowerShell runs here.
    const login = nextOutput()
    const wrapper = buildWindowsHostInteractiveLoginSpawn(exeOf(ai), [dump(), login])
    expect(aiProgramOf(wrapper.command, wrapper.args)).toBe(ai)
    const powershell = wrapper.args.findIndex((arg) => /powershell\.exe$/i.test(arg))
    await runProcess({
      program: wrapper.args[powershell]!,
      args: wrapper.args.slice(powershell + 1)
    })
    expectClean(await delivered(login))
    await wrapper.cleanup()
  })

  it.runIf(onWindows).each(AIS)('%s: a launcher the person made, whatever it opens', async (ai) => {
    poisonHost()
    const own = path.join(root, `atalho ${ai}`)
    mkdirSync(own)
    const head =
      '@ECHO off\r\nGOTO start\r\n:find_dp0\r\nSET dp0=%~dp0\r\nEXIT /b\r\n:start\r\nSETLOCAL\r\nCALL :find_dp0\r\n'
    const shims = {
      node: `${head}IF EXIST "%dp0%\\node.exe" (\r\n  SET "_prog=%dp0%\\node.exe"\r\n) ELSE (\r\n  SET "_prog=node"\r\n  SET PATHEXT=%PATHEXT:;.JS;=;%\r\n)\r\nendLocal & goto #_undefined_# 2>NUL || title %COMSPEC% & "%_prog%"  "%dp0%\\..\\mostra.cjs" %*\r\n`,
      direct: `${head}"%dp0%\\..\\bin\\git.exe"   %*\r\n`
    }
    for (const [kind, text] of Object.entries(shims)) {
      const launcher = path.join(own, kind, `${ai}.cmd`)
      mkdirSync(path.dirname(launcher))
      writeFileSync(launcher, text.replaceAll('\\..\\', '\\..\\..\\'))
      const before = kind === 'direct' ? [dump()] : []
      const inherited = nextOutput()
      await runProcess({ program: launcher, args: [...before, inherited] })
      expectClean(await delivered(inherited))
      const merged = nextOutput()
      runProcessSync({ program: launcher, args: [...before, merged], env: { ...process.env } })
      expectClean(await delivered(merged))

      // The same launcher under a name that is no AI's keeps its environment.
      const other = path.join(own, kind, 'ferramenta.cmd')
      copyFileSync(launcher, other)
      const kept = nextOutput()
      await runProcess({ program: other, args: [...before, kept] })
      expect(await delivered(kept)).toMatchObject({ OPENAI_API_KEY: SECRETS.OPENAI_API_KEY })
    }
  })

  it.each(AIS)('%s: a title or other short text', async (ai) => {
    poisonHost()
    const file = nextOutput()
    spawnSourceControlAgent({
      binary: exeOf(ai),
      args: [dump(), file],
      cwd: root,
      stdinMode: 'ignore',
      useCwdForNative: true,
      env: { ...process.env }
    })
    expectClean(await delivered(file))
  })

  // ChatGPT usage is read by a program opened from this worker, with its own copy of process-host.
  it('every AI: opened from the worker thread, as the usage reading is', async () => {
    poisonHost()
    const entry = await createWorkerThreadChildProcessTestEntry()
    const host = createWorkerThreadChildProcessTestHost(entry.entryPath)
    host.releaseOutput()
    try {
      for (const ai of AIS) {
        const file = nextOutput()
        host.spawn({ program: exeOf(ai), args: [dump(), file], env: { ...process.env } })
        expectClean(await delivered(file))
      }
    } finally {
      await host.dispose()
      await entry.dispose()
    }
  })

  it('claude: the conversation', async () => {
    poisonHost()
    const file = nextOutput()
    const connection = await openClaudeStreamJsonConnection({
      pathToClaudeCodeExecutable: exeOf('claude'),
      prefixArgs: [dump(), file],
      options: {},
      cwd: root,
      env: { ANTHROPIC_API_KEY: 'falsa-da-abertura', CLAUDE_CONFIG_DIR: path.join(root, 'login') }
    })
    const env = await delivered(file)
    await connection.close()
    expectClean(env)
    expect(env.CLAUDE_CONFIG_DIR).toBe(path.join(root, 'login'))
  })

  it('codex: the conversation', async () => {
    poisonHost()
    const file = nextOutput()
    const connection = await spawnCodexAppServerConnection({
      command: exeOf('codex'),
      args: [dump(), file],
      cwd: root,
      env: { OPENAI_API_KEY: 'falsa-da-abertura', CODEX_HOME: path.join(root, 'login') }
    })
    const env = await delivered(file)
    await connection.close()
    expectClean(env)
    expect(env.CODEX_HOME).toBe(path.join(root, 'login'))
  })

  it('codex: the shared conversation Windows starts inside a job', () => {
    poisonHost()
    let block = ''
    const api = {
      spawnSuspendedInJob: (...input: unknown[]) => {
        block = String(input[4])
        return { ok: false }
      },
      resumeSpawned: () => true,
      terminateSpawned: () => true
    }
    spawnSuspendedChildInJob(api as never, {}, { program: exeOf('codex'), args: ['app-server'] })
    const env = Object.fromEntries(
      block.split('\0').map((entry) => entry.split(/=(.*)/s).slice(0, 2) as [string, string])
    )
    expectClean(env)
  })

  it('leaves other programs their environment', async () => {
    poisonHost()
    const file = nextOutput()
    spawnProcess({ program: exeOf('git'), args: [dump(), file, 'claude'] })
    expect((await delivered(file)).GITHUB_TOKEN).toBe('falsa-github')
  })
})

describe('the stand-in AI address', () => {
  const env = { ANTHROPIC_BASE_URL: 'http://127.0.0.1:18998' }
  const flag = { POE2_FAKE_AI_FOR_TESTS: '1' }

  it('needs the test flag, a local address and a development runtime', () => {
    expect(fakeAiAllowed(env, 'C:\\x\\electron.exe', flag)).toBe(true)
    expect(fakeAiAllowed(env, 'C:\\x\\electron.exe', {})).toBe(false)
    expect(fakeAiAllowed({ ANTHROPIC_BASE_URL: 'https://x.invalid' }, 'electron', flag)).toBe(false)
  })

  it('never works in the delivered app', () => {
    expect(fakeAiAllowed(env, 'C:\\Programas\\PathOfNewbie.exe', flag)).toBe(false)
  })
})

describe('recognising the AI behind a launch', () => {
  it.each<[string, string[], AiProgram | null]>([
    ['C:\\a b\\claude.exe', [], 'claude'],
    ['codex-x86_64-pc-windows-msvc.exe', [], 'codex'],
    ['opencode2', [], 'opencode'],
    ['node.exe', ['C:\\n\\node_modules\\@openai\\codex\\bin\\codex.js', 'login'], 'codex'],
    ['node', ['--no-warnings', '/n/node_modules/@anthropic-ai/claude-code/cli.js'], 'claude'],
    ['cmd.exe', ['/d /s /c "^"C:\\Ação\\codex.cmd^" login"'], 'codex'],
    ['wsl.exe', ['-d', 'Ubuntu', '--', 'sh', '-c', "exec env A='b' claude 'auth'"], 'claude'],
    ['git.exe', ['-C', 'D:\\claude', 'status'], null],
    ['node.exe', ['C:\\app\\worker.js', 'claude'], null],
    ['powershell.exe', ['-Command', 'Get-Date'], null]
  ])('%s %j', (program, args, ai) => {
    expect(aiProgramOf(program, args)).toBe(ai)
  })
})

// An upstream update could bring a new launch that skips the cut. These are the files that open
// programs without process-host today and were read one by one: none opens an AI uncut.
describe('launches outside the common path', () => {
  const REVIEWED = path.join(import.meta.dirname, 'direct-launch-files.json')

  it('are only the reviewed ones', () => {
    const main = path.resolve(import.meta.dirname, '../..')
    const source = path.dirname(main)
    const found = ['main', 'shared']
      .flatMap((dir) =>
        readdirSync(path.join(source, dir), { recursive: true, encoding: 'utf8' }).map((file) =>
          path.join(dir, file)
        )
      )
      .filter((file) => file.endsWith('.ts') && !/\.test|test-|\.d\.ts$/.test(file))
      .filter((file) =>
        /^(?:import (?!type)|\} )[^\n]*from '(?:node:)?child_process'|import\('(?:node:child_process|node-pty)'\)|\bspawnSuspendedInJob\(/m.test(
          readFileSync(path.join(source, file), 'utf8')
        )
      )
      .map((file) => file.replaceAll('\\', '/'))
      .toSorted()
    expect(found).toEqual(JSON.parse(readFileSync(REVIEWED, 'utf8')))
  })
})
