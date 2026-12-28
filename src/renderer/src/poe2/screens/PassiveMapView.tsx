import { useState } from 'react'
import type { PassiveMap } from '../data/example-paths'
import { useText } from '../i18n/use-text'
import { MapZoom } from '../map-room/MapZoom'
import { assetUrl } from '../shell/item-images'
import './example-map.css'

/** Placed, pointed at by the conversation, on the way to the goal, or none of these. */
export type NodeState = 'on' | 'next' | 'planned' | ''

function NodeArt(props: {
  art: string | readonly number[]
  radius: number
}): React.JSX.Element | null {
  const { art, radius } = props
  if (typeof art === 'string') {
    return art ? <image href={assetUrl(art)} x="-20" y="-20" width="40" height="40" /> : null
  }
  return (
    <svg x={-radius} y={-radius} width={2 * radius} height={2 * radius} viewBox={art.join(' ')}>
      <image href={assetUrl('skills.webp')} width="1176" height="1606" />
    </svg>
  )
}

export function PassiveMapView(props: {
  map: PassiveMap
  stateOf: (id: string) => NodeState
  /** Its number in the conversation. */
  numberOf: (id: string) => number | null
  nameOf: (id: string) => string
}): React.JSX.Element {
  const { map, stateOf, numberOf, nameOf } = props
  const { t } = useText()
  const [zoom, setZoom] = useState(1)
  const [selected, setSelected] = useState<string | null>(null)
  const scale = (step: number): void =>
    setZoom((value) => Math.max(0.8, Math.min(1.6, value + step)))
  return (
    <div className="mr-map em-map">
      <div className="em-frame">
        <svg viewBox="0 0 660 450" style={{ transform: `scale(${zoom})` }}>
          {map.edges.map(([from, to]) => {
            const a = map.nodes[from]
            const b = map.nodes[to]
            if (!a || !b) {
              return null
            }
            const start = stateOf(from)
            const end = stateOf(to)
            const state = start && end ? (start === 'on' ? end : start) : ''
            return (
              <line
                key={`${from}-${to}`}
                x1={a[0]}
                y1={a[1]}
                x2={b[0]}
                y2={b[1]}
                className={state}
              />
            )
          })}
          {Object.entries(map.nodes).map(([id, [x, y, art, , , large]]) => {
            const state = stateOf(id)
            const radius = large ? 21 : 15
            const number = numberOf(id)
            return (
              <g
                key={id}
                className={`dot ${state} ${selected === id ? 'selected' : ''}`}
                transform={`translate(${x} ${y})`}
                onClick={() => setSelected(id)}
              >
                <title>{nameOf(id)}</title>
                <circle r={radius + 3} />
                <NodeArt art={art} radius={radius} />
                {number ? (
                  <>
                    <circle className="number" cx="19" cy="-19" r="11" />
                    <text data-piece-number={number} x="19" y="-14">
                      {number}
                    </text>
                  </>
                ) : null}
              </g>
            )
          })}
        </svg>
        <p className="mr-quiet">{selected ? nameOf(selected) : t('exampleMap')}</p>
      </div>
      <MapZoom
        onCloser={() => scale(0.15)}
        onFarther={() => scale(-0.15)}
        onAll={() => setZoom(1)}
        all={t('atlasWholeTree')}
      />
    </div>
  )
}
