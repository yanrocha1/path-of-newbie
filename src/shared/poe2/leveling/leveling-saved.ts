import { ITEM_SLOTS } from '../highlight-targets'
import { CAMPAIGN } from './campaign-table'
import type { ActGem, ActPiece, ActPoints, ActSkill, BuildAct } from './guide-acts'
import { LEVELING_ACTS, type LevelingActId, type LevelingText } from './leveling-types'

/** What the person marked in a build, whichever path of it is in use. */
export type LevelingMarks = {
  readonly version: 1
  /** By step: `false` is one the person says they do not have, whatever the game told. */
  readonly steps: Readonly<Record<string, boolean>>
  /** By bonus: the option taken. */
  readonly options: Readonly<Record<string, string>>
}

/** What the AI wrote for one path of a build. A part it did not write stays as the guide has it. */
export type LevelingEdits = {
  readonly version: 1
  readonly acts: Readonly<Partial<Record<LevelingActId, Partial<BuildAct>>>>
  readonly choices: Readonly<
    Record<string, { readonly option: string; readonly why: LevelingText | null }>
  >
}

export const NO_MARKS: LevelingMarks = { version: 1, steps: {}, options: {} }
export const NO_EDITS: LevelingEdits = { version: 1, acts: {}, choices: {} }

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

export const isStepId = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= LONGEST_ID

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
  const { version, steps, options } = looseIn(raw)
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
        )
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
            lookFor: listIn(lookFor).flatMap((words) => wordsIn(words) ?? []),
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
  const { version, acts, choices } = looseIn(raw)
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
    )
  }
}
