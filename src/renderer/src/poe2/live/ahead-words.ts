import type { AheadLack, AheadOf, AheadWhere, OwnSlot } from '../../../../shared/poe2/live'
import type { Poe2Need } from '../../../../shared/poe2/engine'
import type { PlayingAhead } from '../../../../shared/poe2/windows/playing-ahead'
import type { Poe2Texts, TextKey } from '../i18n/texts'
import { SLOT_WORDS } from './slot-words'

const NEEDS = {
  str: 'strength',
  dex: 'dexterity',
  int: 'intelligence',
  spirit: 'tipSpirit'
} as const satisfies Record<Poe2Need, TextKey>

/** Whose the number is, when it is not all of the person's. */
const WHOSE = {
  lent: 'aheadLent',
  build: 'aheadBuild',
  some: 'aheadSome'
} as const satisfies Record<Exclude<AheadOf, 'mine'>, TextKey>

type Words = {
  readonly gem: (english: string) => string
  readonly lines: (lines: readonly string[]) => readonly string[]
}

const whose = ({ t }: Pick<Poe2Texts, 't'>, of: AheadOf): string =>
  of === 'mine' ? '' : `, ${t(WHOSE[of])}`

const slotName = ({ t }: Pick<Poe2Texts, 't'>, slot: string): string =>
  slot in SLOT_WORDS ? t(SLOT_WORDS[slot as OwnSlot]) : slot

/** The line beside the next point, and where to get it once the person asked. */
export function aheadWords(
  texts: Pick<Poe2Texts, 't' | 'n'>,
  words: Words,
  lack: AheadLack,
  read: AheadWhere | 'calculating' | null,
  /** As the app calls the stage that asks it. */
  stage: string | null
): PlayingAhead {
  const { t, n } = texts
  const { what, by, of, points } = lack
  const name = t(NEEDS[what])
  const values = { level: lack.level, what: name, need: n(lack.need), has: n(lack.has) }
  const asks = by === null ? null : 'gem' in by ? words.gem(by.gem) : slotName(texts, by.slot)
  const short = lack.need - lack.has
  const solves = (left: number): string =>
    left <= 0 ? t('aheadSolves') : t('aheadLeft', { n: n(left) })
  const rows = [
    ...(points
      ? [
          {
            place: t('tree'),
            name: null,
            line: t('aheadGives', { n: n(points.gives), what: name }),
            gives: `${t(points.count === 1 ? 'aheadPointOne' : 'aheadPoints', { n: points.count })} · ${solves(short - points.gives)}`
          }
        ]
      : []),
    ...(read === null || read === 'calculating'
      ? []
      : read.rows.map(({ slot, own, lines, instead, left }) => ({
          place: slotName(texts, slot),
          name: own ? (own.name ?? own.base) : t('aheadBuildPiece'),
          line: words.lines(lines).join(' · '),
          gives: [
            solves(left),
            ...(instead === null ? [] : [t('aheadInstead', { line: words.lines([instead])[0]! })])
          ].join(' · ')
        })))
  ].slice(0, 4)
  return {
    what,
    line: lack.maybe
      ? t('aheadLineSome', { ...values, maybe: t('rewardsMayGive', { n: n(lack.maybe) }) })
      : `${t(lack.unsure ? 'aheadLineMaybe' : 'aheadLine', values)}${whose(texts, of)}`,
    why:
      [stage && t('aheadStage', { phase: stage }), asks && t('aheadFor', { who: asks })]
        .filter(Boolean)
        .join(' · ') || null,
    where:
      read === null || read === 'calculating'
        ? read
        : read.missed
          ? {
              rows,
              note: rows.length > 0 ? `${t('aheadAbout')} ${t('aheadPartly')}` : t('aheadMissed'),
              again: true
            }
          : { rows, note: t(rows.length > 0 ? 'aheadAbout' : 'aheadNowhere') }
  }
}
