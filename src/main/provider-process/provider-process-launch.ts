import { withAiChildEnv } from '@orca/process-host/ai-child-env'
import { deleteEnvKeys } from '../../shared/runtime/install-sibling-require'
import { removeAppImageRuntimeEnv } from '../pty/shell-startup/appimage-terminal-env'

export type ProviderProcessLaunch = {
  command: string
  args: string[]
  /** Workspace directory used by the provider process itself. */
  cwd?: string
  /** Overlay on the inherited environment. */
  env?: Record<string, string>
  /** Keys stripped after the overlay. */
  envToDelete?: readonly string[]
}

export function resolveProviderChildEnv(
  launch: Pick<ProviderProcessLaunch, 'env' | 'envToDelete'>,
  baseEnv: NodeJS.ProcessEnv
): NodeJS.ProcessEnv {
  const childEnv: NodeJS.ProcessEnv = { ...baseEnv }
  // Windows children keep only the first sorted alias, so an inherited `PATH` would shadow an overlaid `Path`.
  deleteEnvKeys(childEnv, [...Object.keys(launch.env ?? {}), ...(launch.envToDelete ?? [])])
  Object.assign(childEnv, launch.env)
  removeAppImageRuntimeEnv(childEnv)
  for (const key of launch.envToDelete ?? []) {
    delete childEnv[key]
  }
  return childEnv
}

/** poe2: outside Windows the program opened is a supervisor, so the cut beside the native spawn cannot
 *  tell which AI is behind it. Here the AI is still named. */
export function resolveProviderSpawnEnv(
  launch: ProviderProcessLaunch,
  baseEnv: NodeJS.ProcessEnv
): NodeJS.ProcessEnv {
  const env = resolveProviderChildEnv(launch, baseEnv)
  return withAiChildEnv(launch.command, launch.args, { env }).env
}
