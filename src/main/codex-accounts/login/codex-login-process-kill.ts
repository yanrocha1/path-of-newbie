import type { WindowsHostInteractiveLoginSpawn } from '../../providers/shell-launch/windows/windows-interactive-login-spawn'
import { terminateWindowsProcessTree } from '../../pty/process-retirement/windows-process-tree-kill'
import type { CodexLoginChild } from './codex-login-session'

export async function killLoginProcessTree(
  child: CodexLoginChild,
  interactiveLogin?: WindowsHostInteractiveLoginSpawn | null
): Promise<void> {
  const pid = interactiveLogin?.getTerminationPid?.() ?? child.pid
  if (
    process.platform === 'win32' &&
    typeof pid === 'number' &&
    (child.exitCode ?? child.signalCode) === null
  ) {
    const killed = await terminateWindowsProcessTree(pid, {
      site: 'codex-account-login-teardown'
    }).catch(() => false)
    if (killed) {
      return
    }
  }
  child.kill()
}
