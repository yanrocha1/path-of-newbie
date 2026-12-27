import { windowsSystem32Binary } from '@orca/process-host/windows-system-binary'

/** abrir.ps1 keeps the person's real folders under these names before it swaps them. */
const PERSON_PREFIX = 'POE2_PERSON_'

export type OpenPlan =
  | { kind: 'system' }
  | { kind: 'nothing' }
  | { kind: 'program'; program: string; args: string[]; env: NodeJS.ProcessEnv }

/**
 * A test copy runs in a house of its own, and a browser opened from it would start with an empty
 * profile. There the link opens with the person's real folders; the AI programs never get those.
 */
export function planOpening(url: string, env: NodeJS.ProcessEnv, isPackaged: boolean): OpenPlan {
  if (isPackaged) {
    return { kind: 'system' }
  }
  if (env.ORCA_BACKGROUND_LAUNCH === '1') {
    return { kind: 'nothing' }
  }
  const real = Object.entries(env).filter(([key]) => key.startsWith(PERSON_PREFIX))
  if (real.length === 0) {
    return { kind: 'system' }
  }
  const restored: NodeJS.ProcessEnv = {}
  for (const [key, value] of Object.entries(env)) {
    if (!key.startsWith(PERSON_PREFIX)) {
      restored[key] = value
    }
  }
  delete restored.HOME
  for (const [key, value] of real) {
    restored[key.slice(PERSON_PREFIX.length)] = value
  }
  return {
    kind: 'program',
    program: windowsSystem32Binary('rundll32.exe'),
    args: ['url.dll,FileProtocolHandler', url],
    env: restored
  }
}
