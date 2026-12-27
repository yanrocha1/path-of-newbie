// poe2: names for the environment cut each AI launch prepares early (OpenCode, Claude, Codex).
// The rule itself, and the cut nobody can skip, live beside the native spawn in process-host.
import { cutAiChildEnv, isAiChildEnvKeyAllowed } from '@orca/process-host/ai-child-env'

type ChildEnv = NodeJS.ProcessEnv | Readonly<Record<string, string | undefined>>

/** Keeps ONLY allowed OS + OpenCode runtime variables; strips every API key and token. */
export function filterOpenCodeHelperEnv(env: ChildEnv): Record<string, string> {
  return cutAiChildEnv('opencode', env)
}

/** Returns every key present in `env` or `inherited` that OpenCode is NOT allowed to receive. */
export function disallowedOpenCodeEnvKeys(
  env: Readonly<Record<string, string | undefined>>,
  inherited: NodeJS.ProcessEnv
): string[] {
  return [...new Set([...Object.keys(env), ...Object.keys(inherited)])].filter(
    (key) => !isAiChildEnvKeyAllowed('opencode', key)
  )
}

/** Keeps ONLY allowed OS + Claude runtime variables; strips every API key, token and AI address. */
export function filterClaudeHelperEnv(env: ChildEnv): Record<string, string> {
  return cutAiChildEnv('claude', env)
}

/** Keeps ONLY allowed OS + Codex runtime variables; strips OPENAI_API_KEY and every other key. */
export function filterCodexHelperEnv(env: ChildEnv): Record<string, string> {
  return cutAiChildEnv('codex', env)
}
