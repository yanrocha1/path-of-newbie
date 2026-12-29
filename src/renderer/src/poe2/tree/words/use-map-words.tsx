import { useEffect, useMemo, useRef, useState } from 'react'
import { useText } from '../../i18n/use-text'
import { SetMark } from '../../system/SetMark'
import type { NameBox } from '../draw-names'
import type { TreePoint } from '../tree-scene'
import { drawWords, type PlaceMarks, type WordLook } from './draw-words'
import { TREE_WORDS } from './tree-words-look'
import type { WordBox, WordView } from './word-room'
import { NameLayer } from './name-layer'
import { WordsAway } from './words-away'
import { nothingKept } from './words-kept'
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
      copied?: number | undefined
      marks?: PlaceMarks
      /** Draws the map again. */
      redraw: () => void
    }
  ) => readonly NameBox[]
  /** What lies over the canvas: the names, and one mark for each set of weapons. */
  seals: React.ReactNode
}

const NO_COUNTS: readonly SetCount[] = []

/** The names of a map, which appear as it gets nearer, and one mark for each set. Draw with `draw`
 *  after the points, and put `seals` over the canvas. `isMoving` keeps every name with its point
 *  while the map is dragged, and only that of the next one while it gets closer or farther. Without
 *  `counts` (null) the map has marks of its own. */
export function useMapWords(
  scene: Pick<WordView['scene'], 'points'>,
  counts: readonly SetCount[] | null = NO_COUNTS,
  look: WordLook = TREE_WORDS
): MapWords {
  const { t } = useText()
  const box = useRef<HTMLDivElement>(null)
  const kept = useRef(nothingKept())
  const layer = useRef<NameLayer | null>(null)
  const [away] = useState(() => new WordsAway())
  useEffect(() => () => away.stop(), [away])
  return useMemo(() => {
    kept.current.settled = null
    const sets = (counts ? ([1, 2] as const) : []).flatMap((set) => {
      const own = scene.points.filter((point) => point.marked && point.set === set).length
      const count = counts?.find((one) => one.set === set)
      const said = count ? t('setPoints', { n: count.has, all: count.of }) : String(own)
      return own > 0 || count ? [{ set, said }] : []
    })
    return {
      draw: (context, { redraw, ...view }) => {
        const over = box.current
        const names = over?.querySelector<HTMLElement>('.map-names')
        if (!over || !names) {
          return []
        }
        if (layer.current?.place !== names) {
          layer.current = new NameLayer(names)
        }
        const state = away.look(view.camera.scale, view.isMoving, redraw)
        over.toggleAttribute('data-away', state !== 'here')
        return drawWords(context, {
          ...view,
          look,
          away: state,
          layer: layer.current,
          later: (milliseconds) => away.again(milliseconds, redraw),
          kept: kept.current,
          seals: [...over.querySelectorAll<HTMLElement>('[data-seal]')]
        })
      },
      seals: (
        <div className="map-seals" ref={box}>
          <div className="map-names" aria-hidden="true" />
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
  }, [look, scene, counts, t, away])
}
