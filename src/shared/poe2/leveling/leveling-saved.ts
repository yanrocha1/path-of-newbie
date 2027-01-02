import { ITEM_SLOTS } from '../highlight-targets'
import { actOfLevel, CAMPAIGN } from './campaign-table'
import type { ActGem, ActPiece, ActPoints, ActSkill, BuildAct } from './guide-acts'
import { LOOK_FOR } from './look-for'
import {
  LEVELING_ACTS,
  type LevelingActId,
  type LevelingStep,
  type LevelingText
} from './leveling-types'

/** What the person marked in a build, whichever path of it is in use. */
export type LevelingMarks = {
  readonly version: 1
  /** By step: `false` is one the person says they do not have, whatever the game told. */
  readonly steps: Readonly<Record<string, boolean>>
  /** By bonus: the option taken. */
  readonly options: Readonly<Record<string, string>>
  /** By step of points: how many of its tree the person said they had. A later level asks for more. */
  readonly points?: Readonly<Record<string, number>>
  /** Whether they took all the bonuses was asked, and they answered. */
  readonly asked?: true
  /** Their no: of the bonuses up to this act. Without it, one said in an older version: of all. */
  readonly notAll?: number
  /** What their yes marked, and at which level, to be taken back in one click. */
  readonly all?: { readonly level: number; readonly steps: readonly string[] }
  /** The numbers they read in the game and that the bonuses marked here explain. */
  readonly matched?: Readonly<Partial<Record<MatchedNumber, MatchedAt>>>
  /** When they last matched any. */
  readonly matchedAt?: number
  /** The steps those numbers marked: one marked by hand is in none of them, and weighs more. */
  readonly byMatch?: readonly string[]
}

/** What the game shows of a character and the bonuses of the campaign move. */
export const MATCHED_NUMBERS = [
  'fire',
  'cold',
  'lightning',
  'spirit',
  'mana',
  'energyShield'
] as const
export type MatchedNumber = (typeof MATCHED_NUMBERS)[number]
/** When a number was read, and at which level: a bonus of after the campaign may have come since. */
export type MatchedAt = { readonly level: number | null; readonly at: number }

/** What the AI wrote for one path of a build. A part it did not write stays as the guide has it. */
export type LevelingEdits = {
  readonly version: 1
  readonly acts: Readonly<Partial<Record<LevelingActId, Partial<BuildAct>>>>
  readonly choices: Readonly<
    Record<string, { readonly option: string; readonly why: LevelingText | null }>
  >
  /** What the person put aside to use the app's own: kept here whole, and only not shown. */
  readonly aside?: readonly string[]
}

export const NO_MARKS: LevelingMarks = { version: 1, steps: {}, options: {} }
export const NO_EDITS: LevelingEdits = { version: 1, acts: {}, choices: {} }

const PARTS = ['skills', 'pieces', 'points'] as const satisfies readonly (keyof BuildAct)[]
type Written = Pick<LevelingEdits, 'acts' | 'choices'>
const partKey = (act: LevelingActId, part: string): string => `${act}/${part}`

/** The name of each thing written, to put it aside or bring it back. */
export const keysOf = ({ acts, choices }: Written): readonly string[] => [
  ...LEVELING_ACTS.flatMap((act) =>
    PARTS.filter((part) => acts[act]?.[part]).map((part) => partKey(act, part))
  ),
  ...Object.keys(choices)
]

/** What is in use of what the AI wrote. */
export function editsInUse({ acts, choices, aside = [] }: LevelingEdits): Written {
  const isUsed = (key: string): boolean => !aside.includes(key)
  return {
    acts: Object.fromEntries(
      LEVELING_ACTS.flatMap((act) => {
        const parts = PARTS.filter((part) => acts[act]?.[part] && isUsed(partKey(act, part)))
        return parts.length > 0
          ? [[act, Object.fromEntries(parts.map((part) => [part, acts[act]![part]]))]]
          : []
      })
    ),
    choices: Object.fromEntries(Object.entries(choices).filter(([step]) => isUsed(step)))
  }
}

/** New writing over the old: only what is written again changes, and it comes into use. */
export function withWritten(
  edits: LevelingEdits,
  { acts, choices }: Written,
  isFromGuide: boolean
): LevelingEdits {
  const fresh = new Set(keysOf({ acts, choices }))
  const aside = (isFromGuide ? keysOf(edits) : (edits.aside ?? [])).filter((key) => !fresh.has(key))
  const merged = LEVELING_ACTS.flatMap((act) =>
    edits.acts[act] || acts[act] ? [[act, { ...edits.acts[act], ...acts[act] }] as const] : []
  )
  return {
    version: 1,
    acts: Object.fromEntries(merged),
    choices: { ...edits.choices, ...choices },
    ...(aside.length > 0 && { aside })
  }
}

/** The point nobody knows of, by what is known of the bonuses: it is of the person, and
 *  of no level nor step of the guide. */
export const NO_POINT = 'points/maybe/'

const LONGEST_ID = 200
const MOST = 2000

type Loose = Readonly<Record<string, unknown>>
const looseIn = (raw: unknown): Loose =>
  typeof raw === 'object' && raw !== null && !Array.isArray(raw) ? (raw as Loose) : {}
const listIn = (raw: unknown): readonly unknown[] => (Array.isArray(raw) ? raw.slice(0, MOST) : [])
const textIn = (raw: unknown): string | null =>
  typeof raw === 'string' && raw.length > 0 && raw.length <= 400 ? raw : null
const levelIn = (raw: unknown): number | null =>
  Number.isInteger(raw) && Number(raw) >= 1 && Number(raw) <= 100 ? Number(raw) : null
const countIn = (raw: unknown): number =>
  Number.isInteger(raw) && Number(raw) >= 0 && Number(raw) <= 300 ? Number(raw) : 0

function wordsIn(raw: unknown): LevelingText | null {
  const { pt, en } = looseIn(raw)
  const [a, b] = [textIn(pt), textIn(en)]
  return a !== null && b !== null ? { pt: a, en: b } : null
}

/** Kept from when our words were others: the list has the ones of today. */
const knownWords = (words: LevelingText | null): LevelingText | null =>
  LOOK_FOR.find(({ en }) => en === words?.en) ?? words

export const isStepId = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= LONGEST_ID

/** What the person says of a step by itself is theirs: taking the yes back leaves it, and so does the
 *  next match with the game. */
export function withoutYesOf(marks: LevelingMarks, step: string): LevelingMarks {
  const { all, byMatch } = marks
  const without = (steps: readonly string[]): readonly string[] =>
    steps.filter((one) => one !== step)
  return {
    ...marks,
    ...(all?.steps.includes(step) && { all: { ...all, steps: without(all.steps) } }),
    ...(byMatch?.includes(step) && { byMatch: without(byMatch) })
  }
}

/** The marks with this step done, or not. */
export function withMark(marks: LevelingMarks, step: LevelingStep, done: boolean): LevelingMarks {
  const own = withoutYesOf(marks, step.id)
  const steps = { ...marks.steps, [step.id]: done }
  return step.kind === 'points' && step.upTo !== undefined
    ? { ...own, steps, points: { ...marks.points, [step.id]: step.upTo } }
    : { ...own, steps }
}

/** This many levels after a bonus, who follows the campaign has it. */
export const LEVELS_AFTER = 2

/** The answer to whether the person took every bonus of the levels behind them. One they may not have
 *  reached yet stays unknown, and one they said they do not have stays so. */
export function withAllTaken(
  before: LevelingMarks,
  level: number,
  all: boolean,
  /** Where they are. */
  act: LevelingActId = actOfLevel(level)
): LevelingMarks {
  const { notAll: _, ...marks } = before
  const due = CAMPAIGN.rewards.filter(
    (one) => one.level !== null && one.level + LEVELS_AFTER <= level
  )
  const steps = all
    ? due.map(({ id }) => bonusStep(id)).filter((step) => marks.steps[step] === undefined)
    : []
  const taken = Object.fromEntries(steps.map((step) => [step, true]))
  return {
    ...marks,
    steps: { ...taken, ...marks.steps },
    asked: true,
    ...(!all && { notAll: act }),
    ...(steps.length > 0 && { all: { level, steps } })
  }
}

/** They said that they did not take every bonus, when they were in this act or further. */
export const saidNotAll = (
  { asked, all, notAll }: LevelingMarks,
  { act }: { readonly act: number }
): boolean => asked === true && !all && act <= (notAll ?? Infinity)

/** They have all that comes after the campaign. */
export function withRestTaken(marks: LevelingMarks): LevelingMarks {
  const rest = CAMPAIGN.rewards.filter(({ level, node }) => level === null && node !== null)
  const steps = rest.map(({ id }) => bonusStep(id))
  return {
    ...steps.reduce(withoutYesOf, marks),
    steps: { ...marks.steps, ...Object.fromEntries(steps.map((step) => [step, true])) }
  }
}

/** The yes taken back: what it marked is not known again, but for what the person said since then. */
export function withoutAllTaken({ all, asked, ...marks }: LevelingMarks): LevelingMarks {
  if (!all) {
    return { ...marks, ...(asked && { asked }) }
  }
  const isOfYes = (step: string): boolean =>
    all.steps.includes(step) && marks.steps[step] === true && marks.options[step] === undefined
  return {
    ...marks,
    steps: Object.fromEntries(Object.entries(marks.steps).filter(([step]) => !isOfYes(step)))
  }
}

/** One of the bonuses that let one choose. */
export const choiceOf = (step: string) =>
  CAMPAIGN.rewards.find(({ id, options }) => options.length > 0 && step === bonusStep(id)) ?? null
export const bonusStep = (id: string): string => `bonus/${id}`

const optionsIn = (raw: unknown): readonly (readonly [string, unknown])[] =>
  Object.entries(looseIn(raw)).slice(0, MOST)

const isOption = (step: string, option: unknown): boolean =>
  choiceOf(step)?.options.some(({ id }) => id === option) === true

/** Field by field; null when it is not one of ours. */
export function marksIn(raw: unknown): LevelingMarks | null {
  const { version, steps, options, points, asked, notAll, all, matched, matchedAt, byMatch } =
    looseIn(raw)
  const found = listIn(byMatch).filter(isStepId)
  const same = MATCHED_NUMBERS.flatMap((number) => {
    const { level, at } = looseIn(looseIn(matched)[number])
    return Number.isFinite(at) ? [[number, { level: levelIn(level), at: Number(at) }] as const] : []
  })
  const yes = { level: levelIn(looseIn(all).level), steps: listIn(looseIn(all).steps) }
  const counts = optionsIn(points).filter(
    (one): one is [string, number] => isStepId(one[0]) && countIn(one[1]) > 0
  )
  return version === 1
    ? {
        version,
        steps: Object.fromEntries(
          optionsIn(steps).filter(
            (one): one is [string, boolean] => isStepId(one[0]) && typeof one[1] === 'boolean'
          )
        ),
        options: Object.fromEntries(
          optionsIn(options).filter((one): one is [string, string] => isOption(one[0], one[1]))
        ),
        ...(counts.length > 0 && { points: Object.fromEntries(counts) }),
        ...(asked === true && { asked }),
        ...(countIn(notAll) > 0 && { notAll: countIn(notAll) }),
        ...(same.length > 0 && { matched: Object.fromEntries(same) }),
        ...(Number.isFinite(matchedAt) && { matchedAt: Number(matchedAt) }),
        ...(found.length > 0 && { byMatch: found }),
        ...(yes.level !== null && { all: { level: yes.level, steps: yes.steps.filter(isStepId) } })
      }
    : null
}

function gemIn(raw: unknown): ActGem | null {
  const { gem, level, instead, why, damage } = looseIn(raw)
  const name = textIn(gem)
  return name === null
    ? null
    : {
        gem: name,
        level: levelIn(level),
        instead: textIn(instead),
        why: wordsIn(why),
        ...(typeof damage === 'number' && Number.isFinite(damage) && { damage })
      }
}

const skillsIn = (raw: unknown): readonly ActSkill[] =>
  listIn(raw).flatMap((one) => {
    const gem = gemIn(one)
    const supports = listIn(looseIn(one).supports).flatMap((support) => gemIn(support) ?? [])
    return gem ? [{ ...gem, supports }] : []
  })

const piecesIn = (raw: unknown): readonly ActPiece[] =>
  listIn(raw).flatMap((one) => {
    const { slot: said, unique, base, lookFor, level, why } = looseIn(one)
    const slot = ITEM_SLOTS.find((known) => known === said)
    return slot
      ? [
          {
            slot,
            unique: textIn(unique),
            base: textIn(base),
            lookFor: listIn(lookFor).flatMap((words) => knownWords(wordsIn(words)) ?? []),
            level: levelIn(level),
            why: wordsIn(why)
          }
        ]
      : []
  })

const pointsIn = (raw: unknown): readonly ActPoints[] =>
  listIn(raw).flatMap((one) => {
    const { key, take, back, level, why } = looseIn(one)
    const id = textIn(key)
    return id === null
      ? []
      : [
          {
            key: id,
            take: countIn(take),
            back: countIn(back),
            level: levelIn(level),
            why: wordsIn(why)
          }
        ]
  })

export function editsIn(raw: unknown): LevelingEdits | null {
  const { version, acts, choices, aside } = looseIn(raw)
  if (version !== 1) {
    return null
  }
  const written = LEVELING_ACTS.flatMap((act) => {
    const { skills, pieces, points } = looseIn(looseIn(acts)[act])
    const part: Partial<BuildAct> = {
      ...(Array.isArray(skills) && { skills: skillsIn(skills) }),
      ...(Array.isArray(pieces) && { pieces: piecesIn(pieces) }),
      ...(Array.isArray(points) && { points: pointsIn(points) })
    }
    return Object.keys(part).length > 0 ? [[act, part] as const] : []
  })
  return {
    version,
    acts: Object.fromEntries(written),
    choices: Object.fromEntries(
      optionsIn(choices).flatMap(([step, one]) => {
        const { option, why } = looseIn(one)
        return typeof option === 'string' && isOption(step, option)
          ? [[step, { option, why: wordsIn(why) }]]
          : []
      })
    ),
    ...(Array.isArray(aside) && { aside: listIn(aside).filter(isStepId) })
  }
}
