import { useRef, useState } from 'react'
import { useText } from '../../i18n/use-text'
import { MainFinish } from './MainFinish'
import { MainTreeMap, type MainMapControls } from './MainTreeMap'
import { SPREAD } from './main-scene'
import { MainProgress } from './MainProgress'
import { PointCard } from './PointCard'
import { TreeRuler, type RulerControls } from './TreeRuler'
import type { MainAtlas } from './use-main-atlas'

/** The map as the game has it: the tree from side to side, and a card beside the point. */
export function MapDesign({ atlas }: { atlas: MainAtlas }): React.JSX.Element {
  const { t } = useText()
  const { tree, scene, next, parts, done } = atlas
  const map = useRef<MainMapControls>(null)
  const ruler = useRef<RulerControls>(null)
  // A new next point opens its card; until then the person's own click stands.
  const [shown, setShown] = useState({ next: next?.id, id: next?.id ?? null })
  const openId = shown.next === next?.id ? shown.id : (next?.id ?? null)
  const open = (id: number | null): void => setShown({ next: next?.id, id })
  const node = tree.nodes[String(openId)]
  const here = scene.byId.get(next?.id ?? -1)
  const last = parts.at(-1)
  return (
    <div className="map-design">
      <MainTreeMap
        scene={scene}
        home={here ?? { x: 0, y: ((last?.minY ?? 0) + (last?.maxY ?? 0)) * (SPREAD / 2) }}
        homeKey={String(next?.id)}
        openId={openId}
        onOpen={open}
        onHome={() => open(next?.id ?? null)}
        card={node ? <PointCard atlas={atlas} node={node} onClose={() => open(null)} /> : null}
        over={next ? null : <MainFinish atlas={atlas} />}
        label={t('atlasMapLabel', { n: done })}
        controls={map}
        onSeen={(seen) => ruler.current?.see(seen)}
      >
        <MainProgress atlas={atlas} />
      </MainTreeMap>
      <TreeRuler
        scene={scene}
        parts={parts}
        controls={ruler}
        onGo={(part) => map.current?.lookAt({ x: 0, y: ((part.minY + part.maxY) * SPREAD) / 2 })}
      />
    </div>
  )
}
