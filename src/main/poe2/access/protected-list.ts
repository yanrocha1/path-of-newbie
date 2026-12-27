/** Folders of logins, from the person's own folder. Each is refused whole. */
export const PRIVATE_FROM_HOME = [
  '.claude',
  '.codex',
  '.gemini',
  '.orca',
  '.poe2-app',
  '.ssh',
  '.gnupg',
  '.aws',
  '.azure',
  '.kube',
  '.docker',
  '.password-store',
  '.mozilla',
  '.config/gcloud',
  '.config/gh',
  '.config/opencode',
  '.config/google-chrome',
  '.config/chromium',
  '.config/BraveSoftware',
  '.config/microsoft-edge',
  '.config/vivaldi',
  '.config/opera',
  '.local/share/opencode',
  '.local/share/keyrings',
  'Library/Keychains',
  'Library/Cookies',
  'Library/Safari',
  'Library/Application Support/Google/Chrome',
  'Library/Application Support/Firefox',
  'Library/Application Support/BraveSoftware',
  'Library/Application Support/Microsoft Edge',
  'Library/Application Support/Claude',
  ...[
    'Google/Chrome',
    'Google/Chrome Beta',
    'Chromium',
    'Microsoft/Edge',
    'BraveSoftware',
    'Vivaldi',
    'Yandex',
    'Mozilla',
    'zen',
    'Floorp',
    'librewolf',
    'Waterfox',
    'Opera Software',
    'Microsoft/Credentials',
    'Microsoft/Protect',
    'Microsoft/Crypto',
    'Microsoft/Vault',
    'Microsoft/TokenBroker',
    'Microsoft/IdentityCRL',
    'Microsoft/Windows/INetCookies',
    'Microsoft/Windows/WebCache',
    'Bitwarden',
    '1Password',
    'KeePass',
    'KeePassXC',
    'discord',
    'discordptb',
    'discordcanary',
    'Telegram Desktop',
    'Thunderbird',
    'EpicGamesLauncher',
    'Steam/htmlcache',
    'Claude',
    'Codex',
    'OpenAI',
    'opencode',
    'agy',
    'Antigravity',
    'gcloud',
    'GitHub CLI',
    // Orca keeps logins of AIs too, and so does this app under its other names.
    'orca',
    'poe2-app',
    'poe2-app-dev'
  ].flatMap((place) => [`AppData/Local/${place}`, `AppData/Roaming/${place}`])
]

const PRIVATE_FROM_PROGRAM_DATA = ['Crypto', 'Protect', 'Vault', 'Wlansvc'].map(
  (place) => `Microsoft/${place}`
)
/** Where the programs of the AIs and of keys are told to keep their logins, when not at home. */
export const PRIVATE_BY_VARIABLE: readonly (readonly [string, string])[] = [
  ['CLAUDE_CONFIG_DIR', ''],
  ['CODEX_HOME', ''],
  ['GEMINI_HOME', ''],
  ['GH_CONFIG_DIR', ''],
  ['GNUPGHOME', ''],
  ['XDG_CONFIG_HOME', '/opencode'],
  ['XDG_DATA_HOME', '/opencode'],
  ...PRIVATE_FROM_PROGRAM_DATA.map((place) => ['ProgramData', `/${place}`] as const)
]

/** The name alone says it is a login, wherever the file is. */
export const PRIVATE_NAMES = [
  /^\.env(\..*)?$/,
  /^\.?(netrc|_netrc|git-credentials|npmrc|pypirc|claude\.json.*)$/,
  /^_netrc$/,
  /^id_(rsa|dsa|ecdsa|ed25519)/,
  /\.(pem|key|pfx|p12|ppk|kdbx?|keystore|jks)$/,
  /^\.?credentials(\.json|\.xml|\.db)?$/,
  /^(auth|oauth_creds)\.json$/,
  /^antigravity-oauth-token/,
  // What was typed in a terminal, passwords included.
  /^(consolehost_history\.txt|\.(bash|zsh)_history)$/,
  // Browsers, in whatever profile folder.
  /^(login data|cookies|web data|local state)(-journal| for account)?$/,
  /^(cookies\.sqlite|key[34]\.db|logins(-backup)?\.json|signons\.sqlite)/,
  // Steam's, by which the game signs in.
  /^(loginusers|config|local)\.vdf$/,
  /^ssfn\d+/,
  // The game's settings name the account, and its log holds other people's conversations.
  /^poe2?_production_config\.ini$/,
  /^(latest|kakao)?client([^a-z].*)?\.txt$/
]

/** Path of Building keeps the game account's login in its settings. */
export const PATH_OF_BUILDING_SETTINGS = /(^|\/)path ?of ?building[^/]*\/(.*\/)?settings\.xml$/

/** Any browser or app made like one keeps its sign-ins so, whatever its name. */
export const SIGNED_IN_APP =
  /\/appdata\/(.*\/)?(user data|local storage|session storage|indexeddb|tdata)(\/|$)/
