import { useEffect, useMemo, useRef } from 'react'
import { useText } from '../../i18n/use-text'
import type { TreePoint, TreeScene } from '../tree-scene'

/** The big points the person has, by name. */
export function useNamesOf(scene: TreeScene): readonly TreePoint[] {
  return useMemo(
    () =>
      scene.marked
        .filter(({ node }) => node.name && (node.kind === 'notable' || node.kind === 'keystone'))
        .toSorted((a, b) => a.node.name.localeCompare(b.node.name)),
    [scene]
  )
}

/** The names the map does not write: over one, its point is lit; over a point, its name is. */
export function MapNames(props: {
  points: readonly TreePoint[]
  /** The one under the mouse on the map. */
  lit: TreePoint | null
  onSpot: (point: TreePoint | null) => void
  onOpen: (point: TreePoint) => void
}): React.JSX.Element {
  const { t } = useText()
  const { points, lit, onSpot, onOpen } = props
  const list = useRef<HTMLUListElement>(null)
  useEffect(() => {
    list.current?.querySelector('[data-lit]')?.scrollIntoView({ block: 'nearest' })
  }, [lit])
  return (
    <section className="mr-part">
      <h3>{t('namedPoints')}</h3>
      <ul className="map-names" ref={list}>
        {points.map((point) => (
          <li key={point.node.id}>
            <button
              type="button"
              data-lit={point === lit || undefined}
              onClick={() => onOpen(point)}
              onPointerEnter={() => onSpot(point)}
              onPointerLeave={() => onSpot(null)}
              onFocus={() => onSpot(point)}
              onBlur={() => onSpot(null)}
            >
              {point.node.name}
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
