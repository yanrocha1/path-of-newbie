import type { ChildProcessWithoutNullStreams } from 'node:child_process'
import { spawnProcess } from '@orca/process-host'
import {
  buildConfiguredProxyEnv,
  type NetworkProxySettings
} from '../../../shared/network/network-proxy'
import { withCliRuntimeOnPath } from '../../../shared/shell/command-resolution/node-cli-command-resolution'
import { CODEX_SHORT_LIVED_PROBE_APP_SERVER_ARGS } from '../../codex-cli/codex-read-only-app-server-args'
import {
  resolveAgainAfterRefreshOnMissingProgram,
  resolveStructuredAgentCommandAsync
} from '../../native-chat/agent-launch/structured-agent-command-resolution'
import { terminateWindowsProcessTree } from '../../pty/process-retirement/windows-process-tree-kill'
import {
  refreshHostAgentBaseEnvironmentAfterMiss,
  resolveHostAgentBaseEnvironment
} from '../../runtime/agent-session/environment/structured-agent-shell-environment'
import { CLAUDE_SIGN_IN_ARGS } from './claude-browser-login'
import type { SignInProgram } from './sign-in-program'

/** Windows spells it Path, and two spellings together would leave the choice to chance. */
function withPath(env: NodeJS.ProcessEnv, path: string | undefined): NodeJS.ProcessEnv {
  return path === undefined
    ? env
    : {
        ...Object.fromEntries(Object.entries(env).filter(([key]) => key.toUpperCase() !== 'PATH')),
        PATH: path
      }
}

const kill: SignInProgram['kill'] = async (child) => {
  const ended =
    child.pid !== undefined &&
    child.exitCode === null &&
    (await terminateWindowsProcessTree(child.pid, { site: 'codex-account-login-teardown' }).catch(
      () => false
    ))
  if (!ended) {
    child.kill()
  }
}

/**
 * Where the conversation looks, also after a miss: the saved PATH is read again, so a program
 * installed with the app open is found here too.
 */
export function findOfficialProgram(
  ai: 'claude' | 'codex'
): Promise<{ command: string; path: string | undefined }> {
  return resolveAgainAfterRefreshOnMissingProgram(
    async () => {
      const env = await resolveHostAgentBaseEnvironment({})
      const path = env.PATH ?? env.Path
      const { command } = await resolveStructuredAgentCommandAsync(
        ai,
        {},
        { pathEnv: path ?? null, homePath: env.HOME ?? env.USERPROFILE }
      )
      return { command, path }
    },
    refreshHostAgentBaseEnvironmentAfterMiss,
    { env: ({ path }) => ({ PATH: path }) }
  )
}

// spawnProcess never shows a window, and cuts from the environment what an AI must not see.
async function open(
  ai: 'claude' | 'codex',
  args: readonly string[],
  env: NodeJS.ProcessEnv,
  proxy: NetworkProxySettings | undefined
): Promise<ChildProcessWithoutNullStreams> {
  const { command, path } = await findOfficialProgram(ai)
  return spawnProcess({
    program: command,
    args: [...args],
    env: withCliRuntimeOnPath(command, {
      ...withPath(process.env, path),
      ...buildConfiguredProxyEnv(proxy),
      ...env
    }),
    stdio: ['pipe', 'pipe', 'pipe']
  }) as ChildProcessWithoutNullStreams
}

const claudeOn = (args: readonly string[]): SignInProgram => ({
  start: (home, proxy) =>
    open(
      'claude',
      args,
      {
        CLAUDE_CONFIG_DIR: home,
        // The wider "no nonessential traffic" also silences the limits, which would never be known.
        DISABLE_AUTOUPDATER: '1',
        DISABLE_ERROR_REPORTING: '1',
        DISABLE_TELEMETRY: '1'
      },
      proxy
    ),
  kill
})

/** Claude's own program, on the folder of one account. */
export const claudeProgram = claudeOn(CLAUDE_SIGN_IN_ARGS)

/** The same program, only to say whose the account is. */
export const claudeStatusProgram = claudeOn(['auth', 'status'])

/** OpenAI's own program (Codex), on the folder of one account. */
export const codexProgram: SignInProgram = {
  start: (home, proxy) =>
    open('codex', CODEX_SHORT_LIVED_PROBE_APP_SERVER_ARGS, { CODEX_HOME: home }, proxy),
  kill
}
