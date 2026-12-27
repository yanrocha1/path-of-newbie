/** Where OpenCode keeps its login, its data and its settings. */
export const OPENCODE_PLACE_KEYS: readonly string[] = [
  'XDG_CONFIG_HOME',
  'XDG_DATA_HOME',
  'XDG_STATE_HOME',
  'XDG_CACHE_HOME',
  'XDG_RUNTIME_DIR',
  'OPENCODE_DB',
  'OPENCODE_CONFIG',
  'OPENCODE_CONFIG_DIR'
]

/** The house is a folder of the app's own data, where everything else of the app is too. */
function isAppPlace(place: string, house: string): boolean {
  const plain = (path: string): string => path.replaceAll('/', '\\').toLowerCase()
  const app = plain(house).replace(/\\[^\\]*$/, '')
  return plain(place).startsWith(`${app}\\`) && !/(?:^|\\)\.\.(?:\\|$)/.test(plain(place))
}

/** OpenCode 1.x takes an administrator's settings from here, over everything the app says. */
const SHARED_BY_ALL = ['PROGRAMDATA', 'ALLUSERSPROFILE']

/** OpenCode looks in these before its home, so one set in the person's Windows would win. */
export function openCodeInOwnHouse(env: Record<string, string>, house: string): void {
  for (const [key, value] of Object.entries(env)) {
    // Empty is how the app itself says "none".
    if (OPENCODE_PLACE_KEYS.includes(key.toUpperCase()) && value && !isAppPlace(value, house)) {
      delete env[key]
    }
    if (SHARED_BY_ALL.includes(key.toUpperCase())) {
      delete env[key]
    }
  }
  for (const key of SHARED_BY_ALL) {
    env[key] = `${house}\\ProgramData`
  }
  const places = {
    XDG_CONFIG_HOME: '.config',
    XDG_DATA_HOME: '.local\\share',
    XDG_STATE_HOME: '.local\\state',
    XDG_CACHE_HOME: '.cache'
  }
  for (const [key, folder] of Object.entries(places)) {
    if (!Object.entries(env).some(([name, value]) => name.toUpperCase() === key && value)) {
      env[key] = `${house}\\${folder}`
    }
  }
}
