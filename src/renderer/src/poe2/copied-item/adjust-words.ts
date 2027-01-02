import type { AdjustLine, AdjustNumber } from '../../../../shared/poe2/trade'
import type { Poe2Texts, TextKey } from '../i18n/texts'

const NUMBERS: Record<AdjustNumber, TextKey> = {
  ar: 'tipArmour',
  ev: 'tipEvasion',
  es: 'tipEnergyShield',
  pdps: 'adjustPdps',
  dps: 'adjustDps',
  resistance: 'adjustResistance',
  map_packsize: 'adjustPacks',
  map_magic_monsters: 'adjustMonsters',
  map_iir: 'adjustItemRarity',
  map_rare_monsters: 'adjustMonsterRarity',
  map_revives: 'adjustRevives',
  map_bonus: 'adjustWaystones'
}
/** The site compares these with the quality an item may still get. */
const WITH_QUALITY: ReadonlySet<AdjustNumber> = new Set(['ar', 'ev', 'es', 'pdps', 'dps'])

export const nameOfLine = (
  { number, says }: Pick<AdjustLine, 'number' | 'says'>,
  { t }: Poe2Texts
): string => (number ? t(NUMBERS[number]) : says.join(' + '))

/** What is worth knowing under the name of a line. */
export function aboutLine(line: AdjustLine, { t }: Poe2Texts): string | null {
  const { cannot, isUnread, number, within, isImplicit } = line
  if (number && !cannot) {
    return WITH_QUALITY.has(number)
      ? t('adjustQuality')
      : number === 'resistance'
        ? t('adjustSum')
        : null
  }
  const said = [
    isImplicit ? t('adjustOfBase') : null,
    cannot ? t(isUnread ? 'adjustUnread' : 'adjustCannot') : null,
    within === 'resistance'
      ? t('adjustWithinSum')
      : within
        ? t('adjustWithin', { what: t(NUMBERS[within]) })
        : null
  ].filter((one) => one !== null)
  return said.length > 0 ? said.join('. ') : null
}

const SECOND = 1000
const MINUTE = 60 * SECOND
const HOUR = 60 * MINUTE

/** How long is left, never less than it is. */
export function sayLeft(ms: number, { t, n }: Poe2Texts): string {
  if (ms <= MINUTE) {
    const seconds = Math.ceil(ms / SECOND)
    return seconds > 1 ? t('adjustSeconds', { n: n(seconds) }) : t('adjustSecond')
  }
  const minutes = Math.ceil(ms / MINUTE)
  return ms < HOUR - MINUTE
    ? t('adjustMinutes', { n: n(minutes) })
    : t('adjustHours', { h: n(Math.floor(minutes / 60)), n: n(minutes % 60) })
}

/** The app refuses more than this: `adjust-search.ts`. */
export const MOST = 1_000_000
const marks = ({ l }: Poe2Texts): { readonly point: string; readonly thousands: string } => ({
  point: l({ pt: ',', en: '.' }),
  thousands: l({ pt: '.', en: ',' })
})

/** Without the mark of thousands, so that it is read back as it was. */
export const writeNumber = (value: number, texts: Poe2Texts): string =>
  String(value).replace('.', marks(texts).point)

function numberIn(text: string, texts: Poe2Texts): number {
  const { point, thousands } = marks(texts)
  const said = text.trim()
  const isGrouped = new RegExp(`^\\d{1,3}(?:\\${thousands}\\d{3})+(?:\\${point}\\d+)?$`).test(said)
  const plain = isGrouped ? said.replaceAll(thousands, '') : said
  return /^\d+(?:[.,]\d+)?$/.test(plain) ? Number(plain.replace(',', '.')) : 0
}

const BELOW = /^\s*[-−]/

/** As the person writes it in their language; null when it is no number to ask for. `mayBeBelow`: of a line
 *  that is below zero in the item. */
export function readNumber(text: string, texts: Poe2Texts, mayBeBelow = false): number | null {
  if (mayBeBelow && /^0+$/.test(text.trim())) {
    return 0
  }
  const isBelow = mayBeBelow && BELOW.test(text)
  const value = numberIn(isBelow ? text.replace(BELOW, '') : text, texts)
  return value > 0 && value <= MOST ? (isBelow ? -value : value) : null
}

export const isTooBig = (text: string, texts: Poe2Texts): boolean =>
  numberIn(text.replace(BELOW, ''), texts) > MOST
