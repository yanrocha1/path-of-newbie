import { rm } from 'node:fs/promises'
import path from 'node:path'
import {
  isFilterStep,
  isKeepable,
  type ByAi,
  type FilterStep,
  type Keepable
} from '../../../shared/poe2/session-help/filter-steps'
import { isUseId } from '../../../shared/poe2/use-build'
import { readText, readTextPatiently, writeWhole } from '../saved-data/held-files'

/** The step of each character. Out of the safety copies, as the levels of the vendors: it is of the
 *  person. */
export const FILTER_STEPS_FILE = 'poe2-filter-steps.json'
/** The app's own file as it was before the last change of step. */
export const FILTER_BEFORE_FILE = 'poe2-filter-before.txt'

export type HowClean = {
  readonly step: FilterStep
  readonly keep: readonly Keepable[]
  /** How many files above the person's own it is on, and which own that was. */
  readonly raise: number
  readonly on: string | null
}
export type StepOf = HowClean & {
  /** The last step the person was asked about, or picked beyond. */
  readonly asked: FilterStep
  readonly before: HowClean | null
  /** When it was last cleaned; null once the person said it is fine. */
  readonly cleanedAt: number | null
  /** The last one told, for while the app does not know it. Nobody loses levels, so somebody below it is
   *  another character. */
  readonly level: number | null
  readonly byAi: ByAi | null
}
export type StepsKept = {
  readonly of: Readonly<Record<string, StepOf>>
  /** Whose the file in the game's folder is, and with which build. */
  readonly last: { readonly who: string; readonly build: string } | null
  /** Whose the file kept from before the last change is. */
  readonly fileOf?: string
}

export const NEW_HERE: StepOf = {
  step: 0,
  keep: [],
  raise: 0,
  on: null,
  asked: 0,
  before: null,
  cleanedAt: null,
  level: null,
  byAi: null
}
export const NO_STEPS: StepsKept = { of: {}, last: null }
const MOST_CHARACTERS = 60
const MOST_RAISED = 9

const fieldsOf = (raw: unknown): Record<string, unknown> =>
  typeof raw === 'object' && raw !== null && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : {}

const howClean = (raw: Record<string, unknown>): HowClean => {
  const { step, keep, raise, on } = raw
  return {
    // Damaged, it hides nothing.
    step: isFilterStep(step) ? step : 0,
    keep: Array.isArray(keep) ? [...new Set(keep.filter(isKeepable))] : [],
    raise: Number.isInteger(raise) && Number(raise) > 0 ? Math.min(Number(raise), MOST_RAISED) : 0,
    on: typeof on === 'string' ? on : null
  }
}

function byAiIn(raw: unknown): ByAi | null {
  const { id, isUndone } = fieldsOf(raw)
  return isUseId(id) ? { id, isUndone: isUndone === true } : null
}

function stepIn(raw: unknown): StepOf {
  const fields = fieldsOf(raw)
  const { asked, before, cleanedAt, level, byAi } = fields
  return {
    ...howClean(fields),
    asked: isFilterStep(asked) ? asked : 0,
    before: typeof before === 'object' && before !== null ? howClean(fieldsOf(before)) : null,
    cleanedAt: typeof cleanedAt === 'number' && Number.isFinite(cleanedAt) ? cleanedAt : null,
    level:
      Number.isInteger(level) && Number(level) > 0 && Number(level) <= 100 ? Number(level) : null,
    byAi: byAiIn(byAi)
  }
}

function lastIn(raw: unknown): StepsKept['last'] {
  const { who, build } = fieldsOf(raw)
  return typeof who === 'string' && typeof build === 'string' ? { who, build } : null
}

export function filterSteps(folder: string) {
  const file = path.join(folder, FILTER_STEPS_FILE)
  const before = path.join(folder, FILTER_BEFORE_FILE)
  return {
    async read(): Promise<StepsKept> {
      try {
        const { of, last, fileOf } = fieldsOf(JSON.parse(await readTextPatiently(file)))
        return {
          of: Object.fromEntries(
            Object.entries(fieldsOf(of))
              .slice(-MOST_CHARACTERS)
              .map(([who, one]) => [who, stepIn(one)])
          ),
          last: lastIn(last),
          ...(typeof fileOf === 'string' && { fileOf })
        }
      } catch {
        return NO_STEPS
      }
    },
    write: (steps: StepsKept): Promise<void> => writeWhole(file, JSON.stringify(steps)),
    keepBefore: (text: string): Promise<void> => writeWhole(before, text),
    readBefore: (): Promise<string | null> => readText(before).catch(() => null),
    async forget(): Promise<void> {
      await rm(file, { force: true })
      await rm(before, { force: true })
    }
  }
}
export type FilterSteps = ReturnType<typeof filterSteps>
