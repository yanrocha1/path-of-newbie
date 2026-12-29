import { useMemo, useRef } from 'react'
import { useText } from '../../i18n/use-text'
import { SetMark } from '../../system/SetMark'
import type { NameBox } from '../draw-names'
import type { TreePoint, TreeScene } from '../tree-scene'
import { drawWords, nothingKept } from './draw-words'
import { useNameWay } from './name-way'
import type { WordView } from './word-room'
import './map-words.css'

export type SetCount = { readonly set: 1 | 2; readonly has: number; readonly of: number }

export type MapWords = {
  draw: (
    context: CanvasRenderingContext2D,
    view: WordView & {
      next: TreePoint | null | undefined
      only?: readonly TreePoint[]
      isMoved: boolean
      isMoving: boolean
    }
  ) => readonly NameBox[]
  /** One mark for each set of weapons, beside its points. */
  seals: React.ReactNode
}

/** Undefined with the look of today. */
export function useMapWords(
  scene: TreeScene,
  counts: readonly SetCount[] = []
): MapWords | undefined {
  const { t } = useText()
  const way = useNameWay((all) => all.way)
  const box = useRef<HTMLDivElement>(null)
  const kept = useRef(nothingKept())
  return useMemo(() => {
    if (!way) {
      return undefined
    }
    const sets = ([1, 2] as const).flatMap((set) => {
      const own = scene.marked.filter((point) => point.set === set).length
      const count = counts.find((one) => one.set === set)
      const said = count ? t('setPoints', { n: count.has, all: count.of }) : String(own)
      return own > 0 || count ? [{ set, said }] : []
    })
    return {
      draw: (context, view) =>
        drawWords(context, {
          ...view,
          way,
          kept: kept.current,
          seals: [...(box.current?.querySelectorAll<HTMLElement>('[data-seal]') ?? [])]
        }),
      seals: (
        <div className="map-seals" ref={box} data-way={way}>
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
  }, [way, scene, counts, t])
}
