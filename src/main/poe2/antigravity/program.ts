import { delimiter } from 'node:path'
import type { ChildProcessWithoutNullStreams } from 'node:child_process'
import { spawnProcess } from '@orca/process-host'
import { hasReachedAppVersion } from '../../../shared/app-lifecycle/identity/app-version'
import {
  buildConfiguredProxyEnv,
  type NetworkProxySettings
} from '../../../shared/network/network-proxy'
import {
  resolveAgainAfterRefreshOnMissingProgram,
  resolveStructuredAgentCommandAsync
} from '../../native-chat/agent-launch/structured-agent-command-resolution'
import {
  refreshHostAgentBaseEnvironmentAfterMiss,
  resolveHostAgentBaseEnvironment
} from '../../runtime/agent-session/environment/structured-agent-shell-environment'
import { ANTIGRAVITY_LAUNCH_SPEC, antigravityInstallFolders } from './launch-spec'

const TAIL_CHARS = 64_000
const VERSION_WAITS_MS = 20_000

/** Where the conversation finds it too: the PATH, then where Google's installer puts it. */
function findAntigravity(): Promise<{ command: string; path: string }> {
  return resolveAgainAfterRefreshOnMissingProgram(
    async () => {
      const env = await resolveHostAgentBaseEnvironment({})
      const path = [env.PATH ?? env.Path, ...antigravityInstallFolders(env)]
        .filter(Boolean)
        .join(delimiter)
      const { command } = await resolveStructuredAgentCommandAsync(
        'antigravity',
        {},
        { pathEnv: path, homePath: env.HOME ?? env.USERPROFILE },
        { command: ANTIGRAVITY_LAUNCH_SPEC.command }
      )
      return { command, path }
    },
    refreshHostAgentBaseEnvironmentAfterMiss,
    { env: ({ path }) => ({ PATH: path }) }
  )
}

export type OpenAntigravity = (
  args: readonly string[],
  proxy?: NetworkProxySettings
) => Promise<ChildProcessWithoutNullStreams>

/** No window, and the environment cut to the app's own house (see ai-child-env.ts). */
export const openAntigravity: OpenAntigravity = async (args, proxy) => {
  const { command, path } = await findAntigravity()
  const inherited = Object.entries(process.env).filter(([key]) => key.toUpperCase() !== 'PATH')
  return spawnProcess({
    program: command,
    args: [...args],
    env: { ...Object.fromEntries(inherited), PATH: path, ...buildConfiguredProxyEnv(proxy) },
    stdio: ['pipe', 'pipe', 'pipe']
  }) as ChildProcessWithoutNullStreams
}

export type AntigravityEnded = { code: number | null; out: string; all: string; cut: boolean }

/** Reads a program to its end. What it said stays with the caller: it may hold a sign-in address. */
export function readAntigravity(
  child: ChildProcessWithoutNullStreams,
  options: { signal: AbortSignal; onLine?: (line: string) => void }
): Promise<AntigravityEnded> {
  const { signal, onLine } = options
  let out = ''
  let all = ''
  let cut = false
  const read = (stream: 'stdout' | 'stderr'): void => {
    let pending = ''
    child[stream].setEncoding('utf8').on('data', (text: string) => {
      cut ||= all.length + text.length > TAIL_CHARS
      all = (all + text).slice(-TAIL_CHARS)
      out = stream === 'stdout' ? (out + text).slice(-TAIL_CHARS) : out
      const lines = (pending + text).split(/\r?\n/)
      pending = (lines.pop() ?? '').slice(-TAIL_CHARS)
      if (!signal.aborted) {
        lines.forEach((line) => onLine?.(line))
      }
    })
  }
  read('stdout')
  read('stderr')
  child.stdin.on('error', () => {})
  const stop = (): void => void child.kill()
  signal.addEventListener('abort', stop, { once: true })
  if (signal.aborted) {
    stop()
  }
  return new Promise<AntigravityEnded>((resolve, reject) => {
    child.once('error', reject)
    child.once('close', (code) => resolve({ code, out, all, cut }))
  }).finally(() => signal.removeEventListener('abort', stop))
}

/** An older program would keep the login where the person's own Antigravity keeps theirs. */
export async function assertAntigravityKeepsApart(
  open: OpenAntigravity,
  signal: AbortSignal
): Promise<void> {
  const { out } = await readAntigravity(await open(['--version']), {
    signal: AbortSignal.any([signal, AbortSignal.timeout(VERSION_WAITS_MS)])
  })
  const version = /\d+\.\d+\.\d+/.exec(out)?.[0] ?? ''
  const least = ANTIGRAVITY_LAUNCH_SPEC.minimumVersions?.[0] ?? null
  if (!signal.aborted && !hasReachedAppVersion(version, least)) {
    throw new Error('This Antigravity program is too old for this app.')
  }
}
