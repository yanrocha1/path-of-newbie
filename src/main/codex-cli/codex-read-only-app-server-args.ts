// poe2: every Codex launch turns off plugins, remote plugins and notify so personal plugins/hooks never run.
export const CODEX_DISABLE_PLUGINS_ARGS = [
  '-c',
  'features.plugins=false',
  '-c',
  'features.remote_plugin=false',
  '-c',
  'notify=[]'
] as const

// No root -s/-a: app-server ignores them, and Codex rejects them beside the Command's own --yolo, -a or -s.
export const CODEX_READ_ONLY_APP_SERVER_ARGS = [
  '-c',
  'approval_policy=never',
  // poe2: no launch of ours may touch the person's plugins.
  ...CODEX_DISABLE_PLUGINS_ARGS,
  'app-server'
] as const

// Disable plugins only for short-lived probes; marketplace clones can outlive probe teardown.
export const CODEX_SHORT_LIVED_PROBE_APP_SERVER_ARGS = [
  '-c',
  'approval_policy=never',
  ...CODEX_DISABLE_PLUGINS_ARGS,
  'app-server'
] as const
