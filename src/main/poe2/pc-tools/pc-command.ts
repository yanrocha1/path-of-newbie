import { runProcess } from '@orca/process-host'
import { AI_CHILD_OS_ENV_KEYS, cutAiChildEnv } from '@orca/process-host/ai-child-env'
import { win32 } from 'node:path'

export const LONGEST_COMMAND_MS = 120_000
const MOST_KEPT = 1024 * 1024
/** Windows takes no longer line than this, with the shell and the marks around it. */
const LONGEST_LINE = 28_000

/** Only what the system needs: the command is a child of the app, never of the program that has the
 *  key, and no key or token of this PC goes along. */
export function commandEnv(env: NodeJS.ProcessEnv = process.env): Record<string, string> {
  const system = (from: NodeJS.ProcessEnv) =>
    Object.entries(from).filter(([name]) => AI_CHILD_OS_ENV_KEYS.has(name.toUpperCase()))
  const kept = cutAiChildEnv('opencode', Object.fromEntries(system(env)))
  // Opened from a newer PowerShell, the app would hand its modules to the one of Windows, which cannot
  // read them; without the list, that one finds its own.
  return Object.fromEntries(
    Object.entries(kept).filter(
      ([name]) =>
        AI_CHILD_OS_ENV_KEYS.has(name.toUpperCase()) && name.toUpperCase() !== 'PSMODULEPATH'
    )
  )
}

function shellFor(command: string, env: Record<string, string>): [string, string[]] {
  if (process.platform !== 'win32') {
    return ['/bin/sh', ['-c', command]]
  }
  const root = Object.entries(env).find(([name]) => name.toUpperCase() === 'SYSTEMROOT')?.[1]
  // By their folder: a PC with many modules has PowerShell read every one, for a minute or more, before
  // it finds even `echo`.
  const start =
    "$ProgressPreference='SilentlyContinue';[Console]::OutputEncoding=[Text.Encoding]::UTF8;" +
    'Import-Module "$PSHOME\\Modules\\Microsoft.PowerShell.Management",' +
    '"$PSHOME\\Modules\\Microsoft.PowerShell.Utility" -ErrorAction SilentlyContinue;'
  return [
    win32.join(root ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
    ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', `${start}\n${command}`]
  ]
}

export async function runCommand(
  command: string,
  cwd: string,
  signal: AbortSignal
): Promise<{ text: string; ok: boolean }> {
  if (command.length > LONGEST_LINE) {
    return { text: 'Nothing ran: the command is too long. Do it in smaller steps.', ok: false }
  }
  const env = commandEnv()
  const [program, args] = shellFor(command, env)
  const done = await runProcess(
    {
      program,
      args,
      cwd,
      env,
      signal,
      timeoutMs: LONGEST_COMMAND_MS,
      maxOutputBytes: MOST_KEPT,
      terminationBarrier: true
    },
    'tail'
  )
  const said = [done.stdout, done.stderr].filter((part) => part.trim() !== '').join('\n')
  const how = done.timedOut
    ? 'Stopped: it took more than two minutes.'
    : signal.aborted
      ? 'Stopped by the player.'
      : `Exit code ${done.code ?? 'unknown'}.`
  return { text: `${how}\n${said}`.trim(), ok: done.code === 0 }
}
