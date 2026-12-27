/** What the screens know about a sign-in under way. The address and the code never reach them. */
export type Poe2SignInProvider = 'claude' | 'codex' | 'antigravity'

export type Poe2SignIn = {
  /**
   * `automatic`: the site sends the person back by itself.
   * `offered`: the same, and the program also takes a code when that return fails.
   * `needed`: the site shows a code to paste here.
   * `sent`: the code went to the official program, which is checking it.
   */
  code: 'automatic' | 'offered' | 'needed' | 'sent'
}

/** Each AI has its own sign-in: two may be under way at once, and every call names whose it is. */
export type Poe2SignInApi = {
  /** The sign-in whose page already opened in the browser, or null. */
  current: (provider: Poe2SignInProvider) => Promise<Poe2SignIn | null>
  openAgain: (provider: Poe2SignInProvider) => Promise<void>
  copyLink: (provider: Poe2SignInProvider) => Promise<void>
  /** Opens the page that ends in a code instead of returning by itself. */
  useCode: (provider: Poe2SignInProvider) => Promise<void>
  /** False when it does not look like the site's code; nothing was sent then. */
  sendCode: (provider: Poe2SignInProvider, code: string) => Promise<boolean>
  onChanged: (
    callback: (provider: Poe2SignInProvider, signIn: Poe2SignIn | null) => void
  ) => () => void
}

export const POE2_SIGN_IN_CHANNELS = {
  current: 'poe2SignIn:current',
  openAgain: 'poe2SignIn:openAgain',
  copyLink: 'poe2SignIn:copyLink',
  useCode: 'poe2SignIn:useCode',
  sendCode: 'poe2SignIn:sendCode',
  changed: 'poe2SignIn:changed'
} as const

const OFFICIAL_HOSTS: Record<Poe2SignInProvider, readonly string[]> = {
  claude: ['claude.ai', 'claude.com'],
  codex: ['auth.openai.com'],
  antigravity: ['accounts.google.com']
}
const OFFICIAL_PATHS: Record<Poe2SignInProvider, RegExp> = {
  claude: /\/oauth\/authorize$/,
  codex: /\/oauth\/authorize$/,
  antigravity: /^\/o\/oauth2\/(?:v2\/)?auth$/
}

/** The address as it may be opened, or null when it is not the company's own sign-in page. */
export function officialSignInUrl(provider: Poe2SignInProvider, raw: unknown): string | null {
  if (typeof raw !== 'string' || /[\s"]/.test(raw)) {
    return null
  }
  try {
    const url = new URL(raw)
    const official =
      url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      !url.port &&
      OFFICIAL_HOSTS[provider].includes(url.hostname) &&
      OFFICIAL_PATHS[provider].test(url.pathname)
    return official ? url.href : null
  } catch {
    return null
  }
}

/** One line of the letters such a code uses, so nothing else is ever typed into the program. */
export function signInCode(raw: unknown): string | null {
  const code = typeof raw === 'string' ? raw.trim() : ''
  return /^[\w.~#%+/=-]{6,2000}$/.test(code) ? code : null
}
