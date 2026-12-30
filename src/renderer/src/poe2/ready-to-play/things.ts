import type { CopiedItemState } from '../../../../shared/poe2/copied-item'
import type { LiveState } from '../../../../shared/poe2/live'
import type { FilterState } from '../../../../shared/poe2/session-help'
import { turnAsksSite, turnCopiedItem } from '../copied-item/copied-item-store'
import type { TextKey } from '../i18n/texts'
import { turnLive } from '../live/live-store'
import { turnPictures } from '../pictures/pictures-setting'
import { askHelp, useSessionHelp } from '../session-help/session-help-store'
import type { IconName } from '../shell/Icon'
import { changeWindows, useWindows } from '../windows/windows-store'

/** What helps while playing and can be turned on and off. */
export const THING_IDS = ['follow', 'copied', 'value', 'filter', 'pictures'] as const
export type ThingId = (typeof THING_IDS)[number]

/** As main told each one; null until it does, and `absent` in a version of the app without it. */
export type Known = {
  readonly live: LiveState | null
  readonly copied: CopiedItemState | null
  readonly over: boolean | null
  readonly filter: FilterState | null
  readonly pictures: boolean | 'absent' | null
}

export type ThingNow = {
  readonly isOn: boolean
  /** The person turned it off: the first run does not bring it on by itself. */
  readonly isOffByChoice: boolean
  /** On by itself, and the person was not told yet. */
  readonly isUntold: boolean
}

type Thing = {
  readonly icon: IconName
  readonly name: TextKey
  /** What the person gets, what is read and what is sent, in one line. */
  readonly gain: TextKey
  /** The rest of it, behind "Learn more"; empty when the line says it all. */
  readonly more: readonly TextKey[]
  readonly now: (known: Known) => ThingNow | 'absent' | null
  /** False when it could not be done. */
  readonly turn: (on: boolean) => Promise<boolean>
}

/** For what starts on: it is only off when the person turned it off. */
const startsOn = (isOn: boolean, isUntold = false): ThingNow => ({
  isOn,
  isOffByChoice: !isOn,
  isUntold: isOn && isUntold
})

/** The one list of them. The first run, the screen of who updates, Settings and the buttons that turn
 *  one on in place all go by it. */
export const THINGS: Readonly<Record<ThingId, Thing>> = {
  follow: {
    icon: 'tree',
    name: 'liveTitle',
    gain: 'readyFollow',
    more: ['liveWhat', 'liveReadsText', 'readyFollowNever', 'liveStaysText'],
    now: ({ live }) => live && startsOn(live.on, live.untold),
    turn: turnLive
  },
  copied: {
    icon: 'copy',
    name: 'setCopied',
    gain: 'readyCopied',
    more: ['setCopiedText', 'overOnText', 'setCopiedNeeds', 'overNeedsWindowed'],
    // For the person the answer and the card over the game are one thing.
    now: ({ copied, over }) =>
      copied && over !== null ? startsOn(copied.on && over, copied.untold) : null,
    turn: async (on) => {
      const isDone = await turnCopiedItem(on)
      const needsOver = on && useWindows.getState().state?.over.on !== true
      return isDone && (!needsOver || changeWindows({ name: 'over', value: true }))
    }
  },
  value: {
    icon: 'shop',
    name: 'setAsksSite',
    gain: 'readyValue',
    more: ['setAsksSiteText'],
    // What it does is told in a screen of its own.
    now: ({ copied }) =>
      copied && (copied.asksSite === undefined ? 'absent' : startsOn(copied.asksSite)),
    turn: turnAsksSite
  },
  filter: {
    icon: 'target',
    name: 'filterOn',
    gain: 'readyFilter',
    more: ['filterOnText', 'filterBaseText', 'filterOffHint'],
    // The only one that starts off.
    now: ({ filter }) =>
      filter && { isOn: filter.on, isOffByChoice: filter.isOffByChoice, isUntold: false },
    turn: async (on) => {
      const isDone = await askHelp((api) => api.setFilter(on))
      const { state } = useSessionHelp.getState()
      if (isDone && state?.filter.trouble === 'no-folder') {
        // Its own row already says it.
        useSessionHelp.setState({ seenTrouble: 'no-folder' })
      }
      return isDone
    }
  },
  pictures: {
    icon: 'fire',
    name: 'setPictures',
    gain: 'readyPictures',
    more: [],
    now: ({ pictures }) =>
      pictures === 'absent' || pictures === null ? pictures : startsOn(pictures),
    turn: turnPictures
  }
}

export type ShownThing = ThingNow & { readonly id: ThingId }

/** Those of this version that main already told of, in order. */
export const shownThings = (known: Known): readonly ShownThing[] =>
  THING_IDS.flatMap((id) => {
    const now = THINGS[id].now(known)
    return now === null || now === 'absent' ? [] : [{ id, ...now }]
  })

export const areAllKnown = (known: Known): boolean =>
  THING_IDS.every((id) => THINGS[id].now(known) !== null)

/** What "Turn everything on" turns on: all that is off, also what the person once turned off. */
export const waitingThings = (things: readonly ShownThing[]): readonly ShownThing[] =>
  things.filter(({ isOn }) => !isOn)

/** One after the other, and the ones that could not be done. */
export async function turnThings(
  wants: readonly { readonly id: ThingId; readonly on: boolean }[]
): Promise<readonly ThingId[]> {
  const failed: ThingId[] = []
  for (const { id, on } of wants) {
    if (!(await THINGS[id].turn(on))) {
      failed.push(id)
    }
  }
  return failed
}
