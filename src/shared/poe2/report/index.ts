/** One shows the report and one saves it. Only `send` lets it leave the computer, on the person's press. */
export const POE2_REPORT_CHANNELS = {
  preview: 'poe2-report:preview',
  save: 'poe2-report:save',
  canSend: 'poe2-report:can-send',
  send: 'poe2-report:send'
} as const

export const REPORT_SCREENS = [
  'build',
  'tree',
  'atlas',
  'shop',
  'web',
  'documents',
  'builds',
  'settings',
  'second',
  'playing',
  'leveling',
  'setup',
  'did-not-open'
] as const
export type Poe2ReportScreen = (typeof REPORT_SCREENS)[number]

export const REPORT_AIS = {
  opencode: 'OpenCode',
  chatgpt: 'ChatGPT',
  claude: 'Claude',
  gemini: 'Gemini',
  key: 'Chave de API'
} as const
export type Poe2ReportAi = keyof typeof REPORT_AIS

export const REPORT_LIMITS = {
  text: 4_000,
  errors: 20,
  messages: 40,
  imageBytes: 10 * 1024 * 1024,
  images: 3,
  name: 40,
  /** Each of the two texts the person may have edited. */
  shownText: 400_000
} as const

/** A key or a code pasted over lines: the next ones still look like the middle of it. */
export const NEXT_CODE_LINES = String.raw`(?:\r?\n[ \t]*(?=[\w+/=-]{0,200}(?:\d|[a-z][A-Z]))[\w+/=-]{4,}(?![^\s"',;)\]}]))*`
/** What Path of Building exports: one very long word, always begun like this. Its last line may have
 *  only a letter or two left. */
export const BUILD_CODE = new RegExp(
  String.raw`(?<![\w+/=-])e(?:[JN]|AE|F4)[\w+/=-]{60,}${NEXT_CODE_LINES}(?:\r?\n(?=[a-z]{0,2}[^a-z\s])[\w+/=-]{1,3}(?![^\r\n]))?`,
  'g'
)
/** Enough of it to be known for what it is. */
const CODE_START = 80

/** Never cut inside a word, and marked with `…`: what was cut may no longer look like what it was. */
export function shortenedForReport(whole: string, limit: number = REPORT_LIMITS.text): string {
  // A build's code alone is longer than the limit, and would take the words around it along.
  const text = whole.replace(BUILD_CODE, (code) => code.slice(0, CODE_START))
  return text.length <= limit ? text : `${text.slice(0, limit - 1).replace(/\S+$/, '')}…`
}

export type Poe2ReportMessage = { from: 'person' | 'ai'; text: string }

export type Poe2ReportRequest = {
  happened: string
  expected: string
  screen: Poe2ReportScreen
  language: 'pt' | 'en'
  ai: Poe2ReportAi
  /** What this window saw fail, oldest first. */
  errors: string[]
  /** Only a yes: the program reads the build it keeps. */
  includeBuild: boolean
  /** Null unless the person ticked it. */
  conversation: Poe2ReportMessage[] | null
  /** Chosen or pasted by the person: PNG or JPEG. */
  images: Uint8Array[]
  /** Who the person says they are, empty when they said nothing. */
  name: string
}

export type Poe2ReportPreview =
  | {
      ok: true
      id: string
      /** What the person told, the computer and the errors. */
      summary: string
      /** The build and the conversation, when they were ticked. */
      extras: string | null
      /** The pictures as they go. */
      images: string[]
    }
  | { ok: false; reason: 'image' | 'refused' }

/** The report on screen, with what the person erased or changed in it. */
export type Poe2ReportToSave = { id: string; summary: string; extras: string | null }

export type Poe2ReportSaved = 'saved' | 'cancelled' | 'failed' | 'expired'

/** `number` is the report's own: the same one is never sent twice. */
export type Poe2ReportToSend = Poe2ReportToSave & { number: string }

export type Poe2ReportSent =
  | 'sent'
  | 'offline'
  /** Thirty seconds went by. */
  | 'slow'
  /** Too many from the same place in this hour. */
  | 'hour'
  /** The service took all it takes in a day. */
  | 'full'
  | 'refused'
  | 'big'
  | 'empty'
  | 'expired'

export type Poe2ReportApi = {
  preview: (request: Poe2ReportRequest) => Promise<Poe2ReportPreview>
  /** Saves the report last shown, exactly as the person left it, where they choose. */
  save: (report: Poe2ReportToSave) => Promise<Poe2ReportSaved>
  /** False while the app has no address to send to: then it only saves. */
  canSend: () => Promise<boolean>
  /** Sends the report last shown, exactly as the person left it. */
  send: (report: Poe2ReportToSend) => Promise<Poe2ReportSent>
}
