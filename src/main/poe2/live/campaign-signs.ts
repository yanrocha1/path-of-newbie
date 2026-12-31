import type { LogNote } from './log-notes'
import { isPointPlace, isTown } from './point-rewards'

/** A note of the game that may say which reward or act somebody has. `area`: where they were, by the
 *  game's own code; null when that is not known. */
export type CampaignSign = {
  readonly at: string
  readonly area: string | null
} &
  /** They went where a reward is. */
  /** `from`: the town or the other place of a reward they came from. */
  (
    | { readonly is: 'place'; readonly from?: string }
    | { readonly is: 'points' }
    | { readonly is: 'act' | 'trial'; readonly n: number }
  )

export type CampaignSigns = {
  /** False when the log began after what is known: then nothing can be ruled out. */
  readonly isWhole: boolean
  /** How far the log was read for them: an older version of the app reads on without them. */
  readonly upTo: number | null
  /** Where the person is since the game was opened. */
  readonly area: string | null
  readonly list: readonly CampaignSign[]
}

/** No campaign writes so many, whatever the number of characters. */
const MOST = 4000

const isCode = (raw: unknown): boolean =>
  raw === null || (typeof raw === 'string' && /^\w{1,60}$/.test(raw))

function isSign(raw: unknown): raw is CampaignSign {
  const { at, area, is, n } = (raw ?? {}) as Record<string, unknown>
  const isNumbered = (is === 'act' || is === 'trial') && Number.isInteger(n)
  return typeof at === 'string' && isCode(area) && (is === 'place' || is === 'points' || isNumbered)
}

export function isCampaignSigns(raw: unknown): raw is CampaignSigns {
  const { isWhole, upTo, area, list } = (raw ?? {}) as Record<string, unknown>
  return (
    typeof isWhole === 'boolean' &&
    (upTo === null || Number.isSafeInteger(upTo)) &&
    isCode(area) &&
    Array.isArray(list) &&
    list.every(isSign)
  )
}

/** What the notes add to what is known, in the order of the game's clock: a log read again says nothing
 *  twice. The very same list when nothing came. */
export function withNotes(kept: CampaignSigns, notes: readonly LogNote[]): CampaignSigns {
  const keyOf = ({ at, area, is }: CampaignSign): string =>
    is === 'place' ? `${at} ${area}` : `${at} ${is}`
  const known = new Set(kept.list.map(keyOf))
  const found: CampaignSign[] = []
  let { area } = kept
  const add = (sign: CampaignSign): void => {
    if (!known.has(keyOf(sign))) {
      known.add(keyOf(sign))
      found.push(sign)
    }
  }
  for (const note of notes) {
    if (note.is === 'place') {
      const isSame = area === note.code
      const from = area !== null && (isTown(area) || isPointPlace(area)) ? area : null
      area = note.code
      if (!isSame && isPointPlace(area)) {
        add({ at: note.at, is: 'place', area, ...(from && { from }) })
      }
    } else if (note.is === 'points') {
      add({ at: note.at, is: 'points', area })
    } else if (note.is === 'act' || note.is === 'trial') {
      add({ at: note.at, is: note.is, n: note.n, area })
    } else {
      area = null
    }
  }
  if (found.length === 0) {
    return area === kept.area ? kept : { ...kept, area }
  }
  const all = [...kept.list, ...found].toSorted((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0))
  return {
    ...kept,
    area,
    list: all.slice(-MOST),
    isWhole: kept.isWhole && all.length <= MOST
  }
}
