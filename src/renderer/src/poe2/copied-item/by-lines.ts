import type { CopiedAdjusting, CopiedItemCard } from '../../../../shared/poe2/copied-item'
import {
  rangeWith,
  SLACKS,
  type AdjustChoice,
  type AdjustLine,
  type Slack
} from '../../../../shared/poe2/trade'
import type { Poe2Texts } from '../i18n/texts'
import { isTooBig, MOST, readNumber, sayLeft, writeNumber } from './adjust-words'

/** A line as the person has it on the screen. An empty number is no limit. */
export type Row = {
  readonly line: AdjustLine
  readonly isOn: boolean
  readonly least: string
  readonly most: string
  /** The last one chosen for all of them. */
  readonly slack: Slack
  /** The person wrote one of the two: both stay, whatever the slack. */
  readonly isOwn?: true
}

/** What the search opens with. */
const FIRST_SLACK: Slack = 10

const numbersWith = (
  { value }: AdjustLine,
  slack: Slack,
  texts: Poe2Texts
): Pick<Row, 'least' | 'most'> => {
  if (value === null) {
    return { least: '', most: '' }
  }
  const { min, max } = rangeWith(value, slack)
  return { least: writeNumber(min, texts), most: writeNumber(max, texts) }
}

const isWith = ({ value, min, max }: AdjustLine, slack: Slack): boolean => {
  const range = value === null ? null : rangeWith(value, slack)
  return range === null || (range.min === min && range.max === max)
}

/** Ready to search: around what the item has, or as the person left them the last time. */
export function rowsOf(lines: readonly AdjustLine[], texts: Poe2Texts): readonly Row[] {
  const chosen = lines.filter(({ isChosen }) => isChosen)
  const slack =
    [FIRST_SLACK, ...SLACKS].find((one) => chosen.every((line) => isWith(line, one))) ?? FIRST_SLACK
  return lines.map((line) => ({
    line,
    isOn: line.counted,
    slack,
    ...(line.isChosen && !isWith(line, slack)
      ? {
          least: line.min === null ? '' : writeNumber(line.min, texts),
          most: line.max === undefined ? '' : writeNumber(line.max, texts),
          isOwn: true
        }
      : numbersWith(line, slack, texts))
  }))
}

const hasNumber = ({ line }: Row): boolean => !line.cannot && line.value !== null
const numberOf = ({ line }: Row, text: string, texts: Poe2Texts): number | null =>
  readNumber(text, texts, (line.value ?? 0) < 0)

/** What is wrong with the numbers of a line; null also for one that does not count. */
export function wrongIn(row: Row, texts: Poe2Texts): 'number' | 'big' | 'order' | null {
  const { isOn, least, most } = row
  if (!isOn || !hasNumber(row)) {
    return null
  }
  if (isTooBig(least, texts) || isTooBig(most, texts)) {
    return 'big'
  }
  const [min, max] = [numberOf(row, least, texts), numberOf(row, most, texts)]
  if ((min === null && least.trim() !== '') || (max === null && most.trim() !== '')) {
    return 'number'
  }
  return min !== null && max !== null && max < min ? 'order' : null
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
      const max = hasNumber(row) ? numberOf(row, row.most, texts) : null
      return {
        key: row.line.key,
        min: hasNumber(row) ? numberOf(row, row.least, texts) : null,
        ...(max !== null && { max })
      }
    })

/** The same slack for all of them, also for the ones that do not count now. What the person wrote stays. */
export const withSlack = (rows: readonly Row[], slack: Slack, texts: Poe2Texts): readonly Row[] =>
  rows.map((row) =>
    row.isOwn ? { ...row, slack } : { ...row, slack, ...numbersWith(row.line, slack, texts) }
  )

export const slackOf = (rows: readonly Row[]): Slack => rows[0]?.slack ?? FIRST_SLACK

/** The same of the search of the app's own value; undefined once it answered. */
export function nowOf({ worth, asksWorth }: CopiedItemCard): CopiedAdjusting | undefined {
  switch (worth?.is) {
    case undefined:
      return asksWorth ? { is: 'looking' } : undefined
    case 'looking':
      return { is: 'looking' }
    case 'queued':
      return worth.until === undefined ? { is: 'looking' } : { is: 'queued', until: worth.until }
    case 'wait':
    case 'stopped':
      return { is: worth.is, until: worth.until }
    case 'failed':
      return {
        is: 'failed',
        ...(worth.until !== undefined && { until: worth.until }),
        ...(worth.why && { why: worth.why })
      }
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
      if (now.why && now.why !== 'lost') {
        return t('adjustBadSearch')
      }
      if (now.why === 'lost') {
        return left > 0 ? t('adjustLostFor', { left: sayLeft(left, texts) }) : t('adjustLost')
      }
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
