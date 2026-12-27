import {
  FILTER_FILE,
  FILTER_NAME,
  SIMPLE_BASE,
  type FilterState,
  type FilterTrouble
} from '../../../../shared/poe2/session-help'
import type { OwnSlot } from '../../../../shared/poe2/live'
import type { Poe2Texts, TextKey } from '../i18n/texts'
import { SLOT_WORDS } from '../live/slot-words'

const TROUBLES = {
  'no-folder': 'filterNoFolder',
  taken: 'filterTaken',
  'base-gone': 'filterBaseGone',
  failed: 'filterFailed'
} as const satisfies Record<FilterTrouble, TextKey>

export const troubleText = ({ t }: Poe2Texts, trouble: FilterTrouble): string =>
  t(TROUBLES[trouble], { name: FILTER_FILE })

/** A filter by the name the person knows it by. */
export const baseName = ({ t }: Poe2Texts, name: string): string =>
  name === SIMPLE_BASE ? t('filterSimple') : name

/** The name of the file as the game lists it. */
export const NAMED = { name: FILTER_NAME }

export function slotList({ t, l }: Poe2Texts, slots: readonly OwnSlot[]): string {
  const names = [...new Set(slots.map((slot) => t(SLOT_WORDS[slot])))]
  return new Intl.ListFormat(l({ pt: 'pt-BR', en: 'en-US' })).format(names)
}

/** What stands out now, in one line. */
export function madeText(texts: Poe2Texts, { isWorking, made }: FilterState): string | null {
  const { t } = texts
  if (!made) {
    return isWorking ? t('filterWorking') : null
  }
  const { level, slots, knowsBuild } = made
  if (!knowsBuild) {
    return t('filterNoBuild')
  }
  if (slots.length === 0) {
    return t('filterNothing')
  }
  const list = slotList(texts, slots)
  return level === null
    ? t('filterNoLevel', { slots: list })
    : t('filterAtLevel', { slots: list, n: level })
}
