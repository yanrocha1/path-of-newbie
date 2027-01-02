import { useMemo, useRef } from 'react'
import type { AtlasNode, AtlasTree } from '../../../../shared/poe2/atlas'
import type { PanelAtlas } from '../../../../shared/poe2/windows/panel-report'
import { mainScene, SOON } from '../atlas/main/main-scene'
import { MainMap, type MainMapControls } from '../atlas/main/MainMap'
import type { Poe2Texts } from '../i18n/texts'

/** The part of the tree of the Atlas that the app sent, as a tree of its own. */
function treeOf({ points, language }: PanelAtlas): AtlasTree {
  const known = new Set(points.map(({ id }) => id))
  const nodes = points.map(
    ({ id, x, y, point, name, stats, edges, icon }): AtlasNode => ({
      id,
      x,
      y,
      kind: point === 'notable' ? 'notable' : 'small',
      point,
      name,
      stats,
      edges: edges.filter((one) => known.has(one)),
      options: [],
      ...(icon && { icon })
    })
  )
  return {
    id: 'panel',
    kind: 'main',
    name: '',
    schemaVersion: 1,
    version: '',
    source: '',
    language,
    textLanguage: language,
    points: nodes.length,
    starts: nodes.filter(({ point }) => point === 'start').map(({ id }) => id),
    bounds: { minX: 0, minY: 0, maxX: 0, maxY: 0 },
    nodes: Object.fromEntries(nodes.map((node) => [String(node.id), node]))
  }
}

const nothing = (): void => {}

export function PanelAtlasMap(props: { atlas: PanelAtlas; texts: Poe2Texts }): React.JSX.Element {
  const { atlas, texts } = props
  const controls = useRef<MainMapControls>(null)
  const { tree, scene, numbers } = useMemo(() => {
    const tree = treeOf(atlas)
    const numbers = new Map(atlas.ahead.map(({ id, n }) => [id, n]))
    const scene = mainScene({
      tree,
      placed: atlas.placed,
      options: {},
      left: atlas.ahead.map(({ id }) => id),
      next: atlas.next,
      soon: SOON,
      numbers,
      titleOf: (id) => tree.nodes[String(id)]?.name ?? ''
    })
    return { tree, scene, numbers }
  }, [atlas])
  return (
    <div className="pn-map">
      <MainMap
        tree={tree}
        scene={scene}
        numbers={numbers}
        nextId={atlas.next}
        openId={null}
        onPress={nothing}
        onNext={() => controls.current?.center(atlas.next)}
        label={texts.t('panelAtlasNext')}
        controls={controls}
      />
    </div>
  )
}
