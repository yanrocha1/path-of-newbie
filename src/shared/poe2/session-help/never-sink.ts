import { isUseId } from '../use-build'
import type { ByAi } from './filter-steps'

/** Whose filter the app follows. */
export const NEVER_SINK = 'NeverSink'
export const NEVER_SINK_PROJECT = 'NeverSinkDev/NeverSink-Filter-for-PoE2'
export const NEVER_SINK_PAGE = `https://github.com/${NEVER_SINK_PROJECT}`

/** What the AI asked for in the name of the person, waiting for their yes. */
export type NeverSinkAsked =
  | { readonly to: 'newest'; readonly version: string }
  | { readonly to: 'back'; readonly before: string }
  /** The person's own blocks, taken from this filter to a new file. */
  | {
      readonly to: 'carry'
      readonly version: string
      readonly from: string
      readonly blocks: number
    }

export type NeverSinkState = {
  /** The version under the app's filter now. Null when it is of nobody known, or the app's simple one. */
  readonly using: string | null
  /** A later one, for the page of the filter. */
  readonly offer: string | null
  /** And to be told once while playing. */
  readonly isNews: boolean
  readonly isGetting: boolean
  /** The last press came to nothing: the files did not come, or not whole. */
  readonly notGotten: boolean
  /** What the way back goes to, by name; null without one. */
  readonly before: string | null
  /** The filter under the app's has blocks of the person's own, which the new one would not have. */
  readonly hasOwnBlocks: boolean
  readonly asked: NeverSinkAsked | null
  /** The last change, when the AI made it at once and nothing else came over it. */
  readonly byAi: ByAi | null
}

export const NO_NEVER_SINK: NeverSinkState = {
  using: null,
  offer: null,
  isNews: false,
  isGetting: false,
  notGotten: false,
  before: null,
  hasOwnBlocks: false,
  asked: null,
  byAi: null
}

export const NEVER_SINK_PRESSES = ['use', 'later', 'back', 'yes', 'no'] as const
/** `use` and `later` answer the offer; `yes` and `no`, what the AI asked for. */
export type NeverSinkPress =
  | (typeof NEVER_SINK_PRESSES)[number]
  /** What the AI changed at once goes back, while it is still the last change. */
  | { readonly undo: string }

/** One known press and nothing beside it; null for anything else. */
export function readNeverSinkPress(raw: unknown): NeverSinkPress | null {
  if (typeof raw !== 'object' || raw === null) {
    return NEVER_SINK_PRESSES.find((one) => one === raw) ?? null
  }
  const [only, ...more] = Object.entries(raw)
  return only?.[0] === 'undo' && more.length === 0 && isUseId(only[1]) ? { undo: only[1] } : null
}

/** What the AI changed at once, as the conversation tells it. */
export type NeverSinkReceipt = NeverSinkAsked & { readonly id: string }

export const neverSinkReceipt = (id: string, done: NeverSinkAsked): string =>
  `[neversink change] ${id} ${encodeURIComponent(JSON.stringify(done))}`

const isName = (value: unknown): value is string => typeof value === 'string' && value.length <= 300

export function neverSinkChangeIn(output: string): NeverSinkReceipt | null {
  const [, id, written = ''] =
    /\[neversink change\] ([0-9a-f-]{36}) ([\w%.~!*'()-]+)/.exec(output) ?? []
  if (!isUseId(id)) {
    return null
  }
  try {
    const { to, version, before, from, blocks } = Object(JSON.parse(decodeURIComponent(written)))
    if (to === 'newest' && isName(version)) {
      return { id, to, version }
    }
    if (to === 'back' && isName(before)) {
      return { id, to, before }
    }
    return to === 'carry' && isName(version) && isName(from) && Number.isInteger(blocks)
      ? { id, to, version, from, blocks }
      : null
  } catch {
    return null
  }
}
