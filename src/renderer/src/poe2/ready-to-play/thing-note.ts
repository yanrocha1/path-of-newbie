import type { Poe2Texts } from '../i18n/texts'
import { folderMayHelp, troubleWords } from '../live/live-words'
import { NAMED, troubleText } from '../session-help/help-words'
import type { Known, ThingId } from './things'

/** What is missing for one of them to work, or what is left to do in the game. */
export function thingNote(texts: Poe2Texts, id: ThingId, known: Known): string | null {
  const { t } = texts
  const { live, copied, over, filter } = known
  if (id === 'follow' && live?.on && live.trouble) {
    return live.trouble === 'no-game' ? t('readyNoGame') : troubleWords(texts, live)
  }
  if (id === 'copied' && copied?.on) {
    return copied.broken ? t('setCopiedBroken') : over === false ? t('readyOnlyOver') : null
  }
  if (id !== 'filter' || !filter) {
    return null
  }
  if (filter.on && filter.trouble && filter.trouble !== 'no-folder') {
    return troubleText(texts, filter.trouble)
  }
  if (filter.folder === 'missing') {
    return t('readyNoFilterFolder')
  }
  return filter.under
    ? t('readyFilterOver', { ...NAMED, under: filter.under })
    : t('readyFilterHow', NAMED)
}

/** Whether the person can point at the game's folder from its row. */
export const asksFolder = (id: ThingId, { live }: Known): boolean =>
  id === 'follow' && live?.on === true && folderMayHelp(live)
