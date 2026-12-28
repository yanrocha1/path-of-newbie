import { useImperativeHandle, useRef, type Ref } from 'react'
import { useText } from '../../../i18n/use-text'
import type { Box } from '../../../tree/tree-scene'
import { SPREAD, type MainScene } from '../main-scene'
import type { PartNow } from './tree-parts'

export type RulerControls = { see: (seen: Box) => void }

const WIDTH = 74
/** Taller than the tree is, so that its rows can be told apart. */
const HEIGHT = 330
const PAD = 7

/** The whole tree, small, with what is missing in each part and a frame around what the map shows. */
export function TreeRuler(props: {
  scene: MainScene
  parts: readonly PartNow[]
  onGo: (part: PartNow) => void
  controls: Ref<RulerControls>
}): React.JSX.Element {
  const { t } = useText()
  const { scene, parts, onGo } = props
  const frame = useRef<SVGRectElement>(null)
  const { minX, maxX, minY, maxY } = scene.all
  const across = (x: number): number => PAD + ((x - minX) / (maxX - minX)) * (WIDTH - PAD * 2)
  const down = (y: number): number => PAD + ((y - minY) / (maxY - minY)) * (HEIGHT - PAD * 2)
  useImperativeHandle(props.controls, () => ({
    see: (seen) => {
      const top = Math.max(0, down(seen.minY))
      const left = Math.max(1, across(seen.minX))
      const bottom = Math.min(HEIGHT, down(seen.maxY))
      const right = Math.min(WIDTH - 1, across(seen.maxX))
      const sides = { x: left, y: top, width: right - left, height: Math.max(0, bottom - top) }
      for (const [name, value] of Object.entries(sides)) {
        frame.current?.setAttribute(name, String(Math.max(0, value)))
      }
    }
  }))
  /** Halfway to the next part, as each one is a button as tall as its place in the tree. */
  const edges = parts
    .slice(1)
    .map((part, index) => down(((parts[index]!.minY + part.maxY) / 2) * SPREAD))
  return (
    <div className="tree-ruler" role="group" aria-label={t('atlasTreeParts')}>
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} width={WIDTH} height={HEIGHT} aria-hidden="true">
        {scene.points.map((point) => (
          <circle
            key={point.node.id}
            cx={across(point.x)}
            cy={down(point.y)}
            r={point.planned === 'next' ? 4.5 : point.marked ? 2.7 : 2.2}
            className={point.planned === 'next' ? 'next' : point.marked ? 'on' : ''}
          />
        ))}
        <rect ref={frame} />
      </svg>
      {parts.map((part, index) => {
        const bottom = index === 0 ? HEIGHT : edges[index - 1]!
        const top = edges[index] ?? 0
        const name =
          part.left === 0
            ? t('atlasPartDone', { n: index + 1 })
            : t('atlasPartLeft', { n: index + 1, left: part.left })
        return (
          <button
            key={part.index}
            type="button"
            className={part.isHere ? 'is-here' : ''}
            aria-label={name}
            title={name}
            style={{ top, height: bottom - top }}
            onClick={() => onGo(part)}
          >
            {part.left === 0 ? '✓' : part.left}
          </button>
        )
      })}
    </div>
  )
}
