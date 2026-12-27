import { commandDoes, type CommandAct } from '../../../../shared/poe2/command-does'
import type { Poe2Texts, TextKey } from '../i18n/texts'

const SAYS = {
  list: 'commandLists',
  read: 'commandReads',
  make: 'commandMakes',
  change: 'commandChanges',
  copy: 'commandCopies',
  move: 'commandMoves',
  erase: 'commandErases',
  open: 'commandOpens',
  download: 'commandDownloads'
} as const satisfies Record<CommandAct, TextKey>

const MOST_NAMED = 3

/** The end of a long address, with the mark that there is more: all of it is in the command. */
export function shortPlace(place: string): string {
  if (/^https?:/i.test(place)) {
    return URL.canParse(place) ? new URL(place).hostname : place
  }
  // The name of another PC is never left out.
  if (/^[\\/]{2}/.test(place)) {
    return place
  }
  const mark = place.includes('\\') ? '\\' : '/'
  const parts = place.split(mark).filter(Boolean)
  return parts.length > 3 ? `…${mark}${parts.slice(-2).join(mark)}` : place
}

export type CommandSaid = {
  /** Null when the app does not surely know. */
  readonly does: string | null
  /** It shows the AI what is inside files. */
  readonly isReading: boolean
}

export function sayCommand(command: string, { t, l }: Poe2Texts): CommandSaid {
  const steps = commandDoes(command)
  if (!steps) {
    return { does: null, isReading: false }
  }
  const joined = (names: readonly string[]): string =>
    names.length > MOST_NAMED
      ? t('commandSome', { n: names.length })
      : new Intl.ListFormat(l({ pt: 'pt-BR', en: 'en-US' })).format(names.map(shortPlace))
  const said = steps.map(({ act, what, to }) => {
    const names = what.length > 0 ? joined(what) : t('commandHere')
    return act === 'download' && to !== null
      ? t('commandDownloadsTo', { what: names, to: shortPlace(to) })
      : t(SAYS[act], { what: names, to: to === null ? '' : shortPlace(to) })
  })
  const onlyLooks = steps.every(({ act }) => act === 'list' || act === 'read')
  return {
    does: [...said, ...(onlyLooks ? [t('commandNoChange')] : [])].join(' '),
    isReading: steps.some(({ act }) => act === 'read')
  }
}
