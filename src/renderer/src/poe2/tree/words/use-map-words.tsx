import { useEffect, useMemo, useRef, useState } from 'react'
import type { NameBox } from '../draw-names'
import type { TreePoint } from '../tree-scene'
import { drawWords, type PlaceMarks, type WordLook } from './draw-words'
import { TREE_WORDS } from './tree-words-look'
import type { WordBox, WordView } from './word-room'
import { NameLayer } from './name-layer'
import { WordsAway } from './words-away'
import { nothingKept } from './words-kept'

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
  /** The names, over the canvas. */
  layer: React.ReactNode
}

/** The names of a map, which appear as it gets nearer. Draw with `draw` after the points, and put
 *  `layer` over the canvas. `isMoving` keeps every name with its point while the map is dragged, and
 *  only that of the next one while it gets closer or farther. */
export function useMapWords(
  scene: Pick<WordView['scene'], 'points'>,
  look: WordLook = TREE_WORDS
): MapWords {
  const box = useRef<HTMLDivElement>(null)
  const kept = useRef(nothingKept())
  const names = useRef<NameLayer | null>(null)
  const [away] = useState(() => new WordsAway())
  useEffect(
    () => () => {
      away.stop()
      names.current?.stop()
    },
    [away]
  )
  return useMemo(() => {
    kept.current.settled = null
    return {
      draw: (context, { redraw, ...view }) => {
        const over = box.current
        const place = over?.querySelector<HTMLElement>('.map-names')
        if (!over || !place) {
          return []
        }
        if (names.current?.place !== place) {
          names.current = new NameLayer(place)
        }
        const state = away.look(view.camera.scale, view.isMoving, redraw)
        over.toggleAttribute('data-away', state !== 'here')
        return drawWords(context, {
          ...view,
          look,
          away: state,
          layer: names.current,
          later: (milliseconds) => away.again(milliseconds, redraw),
          kept: kept.current
        })
      },
      layer: (
        <div className="map-words" ref={box}>
          <div className="map-names" aria-hidden="true" />
        </div>
      )
    }
  }, [look, scene, away])
}
