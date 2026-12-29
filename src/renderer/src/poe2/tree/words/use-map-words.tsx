import { useMemo, useRef } from 'react'
import { useText } from '../../i18n/use-text'
import { SetMark } from '../../system/SetMark'
import type { NameBox } from '../draw-names'
import type { TreePoint } from '../tree-scene'
import { drawWords, nothingKept, type WordLook } from './draw-words'
import { TREE_WORDS } from './tree-words-look'
import type { WordBox, WordView } from './word-room'
import './map-words.css'

export type SetCount = { readonly set: 1 | 2; readonly has: number; readonly of: number }

export type MapWords = {
  draw: (
    context: CanvasRenderingContext2D,
    view: Omit<WordView, 'reachOf'> & {
      next?: TreePoint | null | undefined
      taken?: readonly WordBox[]
      only?: readonly TreePoint[]
      isMoved: boolean
      isMoving: boolean
    }
  ) => readonly NameBox[]
  /** One mark for each set of weapons, beside its points. */
  seals: React.ReactNode
}

const NO_COUNTS: readonly SetCount[] = []

/** The names of a map, which appear as it gets nearer, and one mark for each set. Draw with `draw`
 *  after the points, and put `seals` over the canvas. `isMoving` keeps every name with its point, and
 *  one more drawing without it, once the map stops, finds each its place. */
export function useMapWords(
  scene: Pick<WordView['scene'], 'points'>,
  counts: readonly SetCount[] = NO_COUNTS,
  look: WordLook = TREE_WORDS
): MapWords {
  const { t } = useText()
  const box = useRef<HTMLDivElement>(null)
  const kept = useRef(nothingKept())
  return useMemo(() => {
    const sets = ([1, 2] as const).flatMap((set) => {
      const own = scene.points.filter((point) => point.marked && point.set === set).length
      const count = counts.find((one) => one.set === set)
      const said = count ? t('setPoints', { n: count.has, all: count.of }) : String(own)
      return own > 0 || count ? [{ set, said }] : []
    })
    return {
      draw: (context, view) =>
        drawWords(context, {
          ...view,
          look,
          kept: kept.current,
          seals: [...(box.current?.querySelectorAll<HTMLElement>('[data-seal]') ?? [])]
        }),
      seals: (
        <div className="map-seals" ref={box}>
          {sets.map(({ set, said }) => (
            <p key={set} data-seal data-set={set}>
              <SetMark set={set} />
              <span>
                <b>{t('setShort', { n: set })}</b> <span>{said}</span>
              </span>
            </p>
          ))}
        </div>
      )
    }
  }, [look, scene, counts, t])
}
