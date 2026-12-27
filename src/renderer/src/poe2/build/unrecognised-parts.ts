import { useMemo } from 'react'
import { create } from 'zustand'
import type { Poe2Build } from '../../../../shared/poe2/build'
import type { Poe2Unrecognised } from '../../../../shared/poe2/engine'
import { useGameWords } from '../game-tip/use-game-words'
import { itemName } from '../game-tip/item-tip'
import { useText } from '../i18n/use-text'
import { SLOT_WORDS } from '../live/slot-words'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { stageKey, useCalculated } from './calculated'
import { useBuild } from './current-build'

const MOST_NAMED = 4
const CLOSED_KEY = 'poe2.unrecognised.closed'
const MOST_CLOSED = 200
const LONGEST_KEY = 120

const isPlace = (place: string): place is keyof typeof SLOT_WORDS =>
  Object.hasOwn(SLOT_WORDS, place)

function itemOf(build: Poe2Build, id: string) {
  return build.sets.items
    .flatMap(({ slots, jewelSockets }) => [slots, jewelSockets].flatMap(Object.values))
    .find((item) => item.id === id)
}

/** One thing the engine does not know. The key is the same in another opening and another build. */
export type Unknown = { readonly key: string; readonly said: string }

/** What the stage on the screen has and no number counts; empty while nobody knows. */
export function useUnrecognised(): readonly Unknown[] {
  const { t } = useText()
  const words = useGameWords()
  const source = usePoe2Preferences(({ character }) => character)
  const build = useBuild((state) => state.build)
  const selection = useBuild((state) => state.selection)
  const buildKey = useBuild((state) => state.told?.key ?? '')
  const calculated = useCalculated()
  return useMemo(() => {
    const isOfStage =
      source === 'build' && build && selection && calculated.of === stageKey(buildKey, selection)
    const found: Poe2Unrecognised | undefined = isOfStage
      ? calculated.stats?.unrecognised
      : undefined
    if (!found || !build) {
      return []
    }
    const { pieces, gems, points } = found
    const all = [
      ...pieces.map(({ place, id }) => {
        const item = itemOf(build, id)
        // PoB2 has places the screens have no word for, such as a third ring.
        const known = isPlace(place) ? SLOT_WORDS[place] : null
        const where = known || place.startsWith('Jewel ') ? t(known ?? 'unknownJewel') : place
        return {
          key: `piece ${item ? `${item.name}, ${item.base}` : place}`,
          said: item ? t('unknownPiece', { name: itemName(item, { words }), place: where }) : where
        }
      }),
      ...gems.map((name) => ({ key: `gem ${name}`, said: name })),
      ...(points.length > 0
        ? [
            {
              key: `points ${points.join()}`,
              said:
                points.length === 1 ? t('unknownPoint') : t('unknownPoints', { n: points.length })
            }
          ]
        : [])
    ]
    return all.map(({ key, said }) => ({ key: key.slice(0, LONGEST_KEY), said }))
  }, [source, build, selection, buildKey, calculated, t, words])
}

/** Which ones, in a sentence, and that the numbers leave them out. */
export function sayUnrecognised(
  unknown: readonly Unknown[],
  t: ReturnType<typeof useText>['t']
): string {
  // The points come last and say how many they are, so they are never the ones cut.
  const names = unknown.map(({ said }) => said)
  const shown = names.length > MOST_NAMED ? names.slice(0, MOST_NAMED - 1) : names
  const list = shown.join('; ')
  const more = names.length - shown.length
  return t('unknownText', { list: more > 0 ? t('unknownMore', { list, n: more }) : list })
}

function readClosed(): readonly string[] {
  try {
    const closed: unknown = JSON.parse(localStorage.getItem(CLOSED_KEY) ?? '[]')
    return Array.isArray(closed) ? closed.filter((key) => typeof key === 'string') : []
  } catch {
    return []
  }
}

/** What the person was already told of. */
export const useToldUnknown = create<{ closed: readonly string[] }>(() => ({
  closed: readClosed()
}))

export function closeUnrecognised(unknown: readonly Unknown[]): void {
  const keys = unknown.map(({ key }) => key)
  const closed = [...new Set([...keys, ...useToldUnknown.getState().closed])].slice(0, MOST_CLOSED)
  useToldUnknown.setState({ closed })
  try {
    localStorage.setItem(CLOSED_KEY, JSON.stringify(closed))
  } catch {
    // It is said again the next time.
  }
}
