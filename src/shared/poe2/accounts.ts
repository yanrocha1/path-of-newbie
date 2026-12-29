import type { ClaudeVersions } from './claude-versions'

/** The saved accounts and their limits, as the official programs tell them. */
export type Poe2AccountAi = 'chatgpt' | 'claude' | 'gemini'

export type Poe2LimitWindow = {
  /** 0 to 100. Null when the AI did not say. */
  usedPercent: number | null
  /** When it starts over, in ms. Null when the AI did not say. */
  resetsAt: number | null
}

export const POE2_LIMIT_WINDOWS = ['fiveHours', 'week', 'other'] as const
export type Poe2LimitName = (typeof POE2_LIMIT_WINDOWS)[number]

export type Poe2AccountLimits = {
  /** Null when the AI did not speak of this window. */
  fiveHours: Poe2LimitWindow | null
  week: Poe2LimitWindow | null
  /** One of another length, such as the monthly one of ChatGPT's free account. */
  other?: Poe2LimitWindow | null
  /** Null until the first reading. */
  readAt: number | null
  state: 'unknown' | 'reading' | 'ok' | 'failed'
}

export type Poe2Account = {
  /** Only for the calls below; never shown. */
  id: string
  /** Whose it is, without saying who: the same after they sign in again. Only to be compared, on this PC. */
  person: string
  ai: Poe2AccountAi
  /** The nickname the person gave it, or the email. */
  name: string
  email: string | null
  /** In the AI's own words ('plus', 'pro'). Null when it did not say. */
  plan: string | null
  /** At most one per AI. */
  active: boolean
  needsSignIn: boolean
  /** Made by a test version, over the person's own folder: it asks for one sign-in and says why. */
  old: boolean
  limits: Poe2AccountLimits
  /** Only of Claude: which version each name of its list runs, as far as it told. */
  versions?: ClaudeVersions
}

export type Poe2AccountsState = {
  accounts: Poe2Account[]
  /** AIs with no account in use. A login the person keeps on this PC outside the app never counts. */
  withoutAccount: Poe2AccountAi[]
}

export type Poe2AccountsApi = {
  get: () => Promise<Poe2AccountsState>
  onChanged: (callback: (state: Poe2AccountsState) => void) => () => void
  /** Changes the account in use of that AI. Only ever after the person's click. */
  select: (id: string) => Promise<void>
  /** Reads the limits again: of that account, or of the one in use of each AI. */
  refreshLimits: (id?: string) => Promise<void>
  /** Null shows the email again. */
  rename: (id: string, name: string | null) => Promise<void>
  /** Takes the account out of this app. The screen asks first. */
  remove: (id: string) => Promise<void>
}

export const POE2_ACCOUNTS_CHANNELS = {
  get: 'poe2Accounts:get',
  select: 'poe2Accounts:select',
  refreshLimits: 'poe2Accounts:refreshLimits',
  rename: 'poe2Accounts:rename',
  remove: 'poe2Accounts:remove',
  changed: 'poe2Accounts:changed'
} as const
