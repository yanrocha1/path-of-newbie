import { isUseId } from '../use-build'

/** How much the filter hides, from "all in sight" to "the leanest". The number is the place in it. */
export const FILTER_STEPS = [0, 1, 2, 3, 4, 5] as const
export type FilterStep = (typeof FILTER_STEPS)[number]
export const ALL_IN_SIGHT: FilterStep = 0

export const isFilterStep = (value: unknown): value is FilterStep =>
  FILTER_STEPS.some((one) => one === value)
/** The step this many away, never past either end. */
export const stepBy = (step: FilterStep, by: number): FilterStep =>
  FILTER_STEPS[Math.min(FILTER_STEPS.length - 1, Math.max(0, step + by))]!

/** What the person can order never to be hidden, by the words of the game. */
export const KEEPABLE = [
  'Amulets',
  'Belts',
  'Body Armours',
  'Boots',
  'Bows',
  'Bucklers',
  'Charms',
  'Crest Shields',
  'Crossbows',
  'Daggers',
  'Foci',
  'Gloves',
  'Helmets',
  'Life Flasks',
  'Mana Flasks',
  'One Hand Maces',
  'One Hand Swords',
  'Quarterstaves',
  'Quivers',
  'Rings',
  'Sceptres',
  'Spears',
  'Stackable Currency',
  'Staves',
  'Talismans',
  'Targes',
  'Tower Shields',
  'Traps',
  'Two Hand Maces',
  'Two Hand Swords',
  'Wands'
] as const
export type Keepable = (typeof KEEPABLE)[number]
export const isKeepable = (value: unknown): value is Keepable =>
  KEEPABLE.some((one) => one === value)

/** What the AI asked for in the name of the person, waiting for their yes. */
export type FilterAsked = {
  readonly step: FilterStep
  readonly keep: readonly Keepable[]
}

/** The last change of the filter, when the AI made it at once. */
export type ByAi = { readonly id: string; readonly isUndone: boolean }

export type FilterCleaning = {
  /** The step of the character in play; null while the app does not know who plays or with which build. */
  readonly step: FilterStep | null
  /** The one that goes with the moment of the game. Null without a level. */
  readonly due: FilterStep | null
  /** The one to suggest now. */
  readonly suggested: FilterStep | null
  readonly keep: readonly Keepable[]
  readonly suggests: boolean
  /** Cleans without asking. */
  readonly byItself: boolean
  /** It was cleaned a while ago, and one press goes back. */
  readonly isFresh: boolean
  readonly asked: FilterAsked | null
  readonly byAi: ByAi | null
}

export const NO_CLEANING: FilterCleaning = {
  step: null,
  due: null,
  suggested: null,
  keep: [],
  suggests: true,
  byItself: false,
  isFresh: false,
  asked: null,
  byAi: null
}

/** What the window may ask of the cleaning, one thing at a time. */
export type CleaningChange =
  /** The person said yes to the suggestion they saw. */
  | { readonly accept: FilterStep }
  | { readonly later: FilterStep }
  /** By hand, in the page of the filter. */
  | { readonly step: FilterStep }
  | { readonly tooMuch: true }
  /** Closes the way back that stays for a while. */
  | { readonly fine: true }
  /** The answer to what the AI asked for. */
  | { readonly asked: boolean }
  /** What the AI changed at once goes back, while it is still the last change. */
  | { readonly undo: string }
  | { readonly suggests: boolean }
  | { readonly byItself: boolean }
  | { readonly mayHide: Keepable }

const READERS: Readonly<Record<string, (value: unknown) => boolean>> = {
  accept: isFilterStep,
  later: isFilterStep,
  step: isFilterStep,
  tooMuch: (value) => value === true,
  fine: (value) => value === true,
  asked: (value) => typeof value === 'boolean',
  undo: isUseId,
  suggests: (value) => typeof value === 'boolean',
  byItself: (value) => typeof value === 'boolean',
  mayHide: isKeepable
}

/** One known change and nothing beside it; null for anything else. */
export function readCleaningChange(raw: unknown): CleaningChange | null {
  if (typeof raw !== 'object' || raw === null) {
    return null
  }
  const [only, ...more] = Object.entries(raw)
  return only && more.length === 0 && Object.hasOwn(READERS, only[0]) && READERS[only[0]]!(only[1])
    ? ({ [only[0]]: only[1] } as CleaningChange)
    : null
}
