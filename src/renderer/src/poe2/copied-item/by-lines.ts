import type { CopiedAdjusting, CopiedItemCard } from '../../../../shared/poe2/copied-item'
import {
  leastWith,
  SLACKS,
  type AdjustChoice,
  type AdjustLine,
  type Slack
} from '../../../../shared/poe2/trade'
import type { Poe2Texts } from '../i18n/texts'
import { isTooBig, MOST, readNumber, sayLeft, writeNumber } from './adjust-words'

/** A line as the person has it on the screen. */
export type Row = {
  readonly line: AdjustLine
  readonly isOn: boolean
  readonly least: string
  /** Empty while there is none. */
  readonly most: string
}

export const rowsOf = (lines: readonly AdjustLine[], texts: Poe2Texts): readonly Row[] =>
  lines.map((line) => ({
    line,
    isOn: line.counted,
    least: line.min === null ? '' : writeNumber(line.min, texts),
    most: line.max === undefined ? '' : writeNumber(line.max, texts)
  }))

const hasNumber = ({ line }: Row): boolean => !line.cannot && line.value !== null

/** What is wrong with the numbers of a line; null also for one that does not count. */
export function wrongIn(row: Row, texts: Poe2Texts): 'number' | 'big' | 'order' | null {
  const { isOn, least, most } = row
  if (!isOn || !hasNumber(row)) {
    return null
  }
  if (isTooBig(least, texts) || isTooBig(most, texts)) {
    return 'big'
  }
  const [min, max] = [readNumber(least, texts), readNumber(most, texts)]
  if (min === null || (max === null && most.trim() !== '')) {
    return 'number'
  }
  return max !== null && max < min ? 'order' : null
}

export function sayWrong(rows: readonly Row[], texts: Poe2Texts): string | null {
  const { t, n } = texts
  if (!rows.some(({ isOn }) => isOn)) {
    return t('adjustPickOne')
  }
  const wrong = rows.map((row) => wrongIn(row, texts))
  return wrong.includes('big')
    ? t('adjustTooBig', { most: n(MOST) })
    : wrong.includes('number')
      ? t('adjustNumber')
      : wrong.includes('order')
        ? t('adjustOrder')
        : null
}

export const choiceOf = (rows: readonly Row[], texts: Poe2Texts): readonly AdjustChoice[] =>
  rows
    .filter(({ isOn }) => isOn)
    .map((row) => {
      const max = hasNumber(row) ? readNumber(row.most, texts) : null
      return {
        key: row.line.key,
        min: hasNumber(row) ? readNumber(row.least, texts) : null,
        ...(max !== null && { max })
      }
    })

/** The same slack for all of them, also for the ones that do not count now. */
export const withSlack = (rows: readonly Row[], slack: Slack, texts: Poe2Texts): readonly Row[] =>
  rows.map((row) =>
    hasNumber(row) ? { ...row, least: writeNumber(leastWith(row.line.value!, slack), texts) } : row
  )

/** The ones the numbers on the screen may be of: a small number is the same in more than one. */
export const slacksOf = (rows: readonly Row[], texts: Poe2Texts): readonly Slack[] => {
  const counted = rows.filter((row) => row.isOn && hasNumber(row))
  return counted.length === 0
    ? []
    : SLACKS.filter((slack) =>
        counted.every(
          ({ line, least }) => readNumber(least, texts) === leastWith(line.value!, slack)
        )
      )
}

/** The same of the search of the app's own value; undefined once it answered. */
export function nowOf({ worth, asksWorth }: CopiedItemCard): CopiedAdjusting | undefined {
  switch (worth?.is) {
    case undefined:
      return asksWorth ? { is: 'looking' } : undefined
    case 'looking':
    case 'queued':
      return { is: 'looking' }
    case 'wait':
    case 'stopped':
      return { is: worth.is, until: worth.until }
    case 'failed':
      return { is: 'failed', ...(worth.until !== undefined && { until: worth.until }) }
    case 'league':
      return { is: 'league' }
    default:
      return undefined
  }
}

/** How the search goes, or why it was not made and how long is left. */
export function sayNow(
  now: CopiedAdjusting | undefined,
  left: number,
  texts: Poe2Texts
): string | null {
  const { t } = texts
  switch (now?.is) {
    case undefined:
      return null
    case 'looking':
      return t('adjustLooking')
    case 'failed':
      return now.until === undefined
        ? t('adjustFailed')
        : left > 0
          ? t('adjustFailedFor', { left: sayLeft(left, texts) })
          : t('adjustFree')
    case 'league':
      return t('worthLeague')
    case 'queued':
      return left > 0 ? t('adjustQueued', { left: sayLeft(left, texts) }) : t('adjustLooking')
    case 'wait':
    case 'stopped':
      return left > 0
        ? t(now.is === 'wait' ? 'adjustWait' : 'adjustStopped', { left: sayLeft(left, texts) })
        : t('adjustFree')
  }
}
