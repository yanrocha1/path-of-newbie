// poe2: single source of truth for app identity, naming, and isolation from installed Orca.
import identityJson from './app-identity.json'

export type Poe2AppIdentity = {
  readonly displayName: string
  /** Ours, the one people see. package.json keeps the version of Orca this fork is built on. */
  readonly version: string
  readonly appId: string
  readonly slug: string
  readonly executableName: string
  readonly userDataDirName: string
  readonly devUserDataDirName: string
  readonly worktreeDevProfilesDirName: string
  readonly protocolScheme: string
  readonly localDataDirName: string
  readonly homeDirName: string
  readonly pipePrefix: string
  readonly tempDirPrefix: string
  readonly wsPort: number
  readonly devWsPort: number
  readonly devRendererPortBase: number
  readonly devCdpPortBase: number
  readonly managedPolicyVendor: string
  readonly managedPolicySubkey: string
  /** The game's own pictures, fetched as they show. They are not ours: see NOTICE. */
  readonly gamePictures: boolean
  /** Only in an installed copy made for a test, under another name: it may be given a pretend server of
   *  the same PC. Never in the file of the app people have. */
  readonly testCopy?: boolean
  /** What a copied item is worth, asked of the official trade site. */
  readonly tradeValues: boolean
  /** Gemini, by the person's own account in Google's Antigravity. */
  readonly geminiByAntigravity: boolean
  /** The AI on a key of the person's own, of DeepSeek, OpenRouter or Google. */
  readonly apiKeys: boolean
}

export const POE2_APP_IDENTITY: Poe2AppIdentity = identityJson
