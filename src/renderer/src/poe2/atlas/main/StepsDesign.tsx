import { useMemo, useRef, useState } from 'react'
import { useText } from '../../i18n/use-text'
import { useAtlasWords } from '../use-atlas-words'
import { MainFinish } from './MainFinish'
import { MainTreeMap, type MainMapControls } from './MainTreeMap'
import { SPREAD } from './main-scene'
import { MainProgress } from './MainProgress'
import { optionOf } from './mark-point'
import { PartSteps } from './PartSteps'
import { PointCard } from './PointCard'
import type { MainAtlas } from './use-main-atlas'

const THEN = 2

function ThenList(props: {
  atlas: MainAtlas
  onOpen: (id: number) => void
}): React.JSX.Element | null {
  const { t } = useText()
  const { pointTitle } = useAtlasWords()
  const { tree, left, numbers, options, steps } = props.atlas
  const then = left.slice(1, THEN + 1).flatMap((id) => tree.nodes[String(id)] ?? [])
  if (then.length === 0) {
    return null
  }
  return (
    <>
      <h3>{t('atlasThen')}</h3>
      <ol className="main-then">
        {then.map((node) => {
          const wanted = optionOf(options, steps, node.id)
          const at = node.options.findIndex(({ id }) => id === wanted)
          return (
            <li key={node.id}>
              <button type="button" onClick={() => props.onOpen(node.id)}>
                <b>{numbers.get(node.id)}</b>
                <span lang={node.name ? tree.language : undefined}>
                  {pointTitle(node, numbers.get(node.id))}
                </span>
                {at === -1 ? null : <small>{t('atlasChooseShort', { n: at + 1 })}</small>}
              </button>
            </li>
          )
        })}
      </ol>
    </>
  )
}

/** One part of the tree at a time, and the guide that says each step of it. */
export function StepsDesign({ atlas }: { atlas: MainAtlas }): React.JSX.Element {
  const { t } = useText()
  const { tree, scene, next, parts, done } = atlas
  const map = useRef<MainMapControls>(null)
  const here = parts.findIndex(({ isHere }) => isHere)
  const [seen, setSeen] = useState({ next: next?.id, part: here, open: null as number | null })
  const { part: at, open } = seen.next === next?.id ? seen : { part: here, open: null }
  const part = parts[at] ?? parts[0]!
  const show = (change: { part?: number; open?: number | null }): void =>
    setSeen({ next: next?.id, part: at, open, ...change })
  // The guide says it anyway.
  const openId = open === next?.id ? null : open
  const node = tree.nodes[String(openId)]
  const lit = useMemo(() => new Set(part.ids), [part])
  const band = { minY: part.minY * SPREAD, maxY: part.maxY * SPREAD }
  const point = at === here ? scene.byId.get(next?.id ?? -1) : undefined
  return (
    <>
      <PartSteps
        parts={parts}
        shown={at}
        onShow={(index) => {
          show({ part: index, open: null })
          if (index === at) {
            map.current?.home()
          }
        }}
      />
      <div className="steps-design">
        <MainTreeMap
          scene={scene}
          home={{ x: point?.x ?? 0, y: point?.y ?? (band.minY + band.maxY) / 2, band }}
          homeKey={`${next?.id} ${at}`}
          openId={openId}
          onOpen={(id) => show({ open: id })}
          onHome={() => show({ part: here, open: null })}
          lit={lit}
          label={t('atlasMapLabel', { n: done })}
          controls={map}
        >
          <MainProgress atlas={atlas} />
        </MainTreeMap>
        <div className="main-guide">
          {node ? (
            <PointCard atlas={atlas} node={node} onClose={() => show({ open: null })} />
          ) : next ? (
            <PointCard atlas={atlas} node={next} />
          ) : (
            <MainFinish atlas={atlas} />
          )}
          <ThenList
            atlas={atlas}
            onOpen={(id) =>
              show({ part: parts.findIndex(({ ids }) => ids.includes(id)), open: id })
            }
          />
        </div>
      </div>
    </>
  )
}
