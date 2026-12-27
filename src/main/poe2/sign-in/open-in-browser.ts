import { app, shell } from 'electron'
import { spawnProcess } from '@orca/process-host'
import { planOpening } from './open-for-person'

/** Opens a page in the person's own default browser. The address is never logged. */
export async function openInBrowser(url: string): Promise<void> {
  const plan = planOpening(url, process.env, app.isPackaged)
  if (plan.kind === 'nothing') {
    console.info(`[poe2] hidden run: did not open ${new URL(url).host}`)
    return
  }
  if (plan.kind === 'system') {
    await shell.openExternal(url)
    return
  }
  const child = spawnProcess({
    program: plan.program,
    args: plan.args,
    env: plan.env,
    stdio: 'ignore'
  })
  child.on('error', () => console.warn('[poe2] the browser did not open'))
}
