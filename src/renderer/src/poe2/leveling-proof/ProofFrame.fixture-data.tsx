import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { ClassSymbol } from '../art/ClassSymbol'
import { Icon, type IconName } from '../shell/Icon'
import { Poe2Shell } from '../shell/Poe2Shell'
import { LICH } from './ProofParts.fixture-data'

export type ProofTab = 'playing' | 'leveling' | 'build' | 'tree' | 'trees' | 'atlas' | 'shop'
const TABS: Record<ProofTab, readonly [string, IconName]> = {
  playing: ['Jogando', 'playing'],
  leveling: ['Leveling', 'otherWay'],
  build: ['Build', 'build'],
  tree: ['Árvore', 'tree'],
  trees: ['Árvores', 'tree'],
  atlas: ['Atlas', 'atlas'],
  shop: ['Compras', 'shop']
}
/** Where the browser and the person's builds went: `icons` and `build` at the end of the band,
 *  `apart` beside the app's name and in the title of the build. */
export type BandEnd = 'icons' | 'build' | 'apart'

const Square = (props: { icon: IconName; label: string }): React.JSX.Element => (
  <button type="button" className="lv-square" aria-label={props.label} title={props.label}>
    <Icon name={props.icon} inherit />
  </button>
)

function Band(props: {
  tabs: readonly ProofTab[]
  tab: ProofTab
  end: BandEnd
}): React.JSX.Element {
  const { tabs, tab, end } = props
  return (
    <nav className="tab-band" aria-label="Telas">
      {tabs.map((id) => (
        <button key={id} type="button" aria-current={id === tab ? 'page' : undefined}>
          <Icon name={TABS[id][1]} inherit />
          <span>{TABS[id][0]}</span>
        </button>
      ))}
      {end === 'apart' ? null : (
        <div className="lv-band-end">
          <Square icon="browser" label="Navegador" />
          {end === 'icons' ? (
            <Square icon="followers" label="Minhas builds" />
          ) : (
            <button type="button" className="lv-build-chip" title="Minhas builds">
              <ClassSymbol character={LICH} size={20} />
              <span>Pretend Lich</span>
              <Icon name="followers" size={18} />
            </button>
          )}
        </div>
      )}
    </nav>
  )
}

/** The real app around it: the conversation is the app's own, and only the right side is a drawing. */
export function ProofFrame(props: {
  tabs: readonly ProofTab[]
  tab: ProofTab
  end: BandEnd
  children: React.ReactNode
}): React.JSX.Element {
  const { children, ...band } = props
  const [places, setPlaces] = useState<{ main: Element; icons: Element } | null>(null)
  useEffect(() => {
    const look = (): void => {
      const main = document.querySelector('.poe2 main')
      const icons = document.querySelector('.poe2 .brandbar .icons')
      if (main && icons) {
        setPlaces((before) => (before?.main === main ? before : { main, icons }))
      }
    }
    const watch = new MutationObserver(look)
    watch.observe(document.body, { childList: true, subtree: true })
    look()
    return () => watch.disconnect()
  }, [])
  return (
    <div className="lv-proof" data-end={band.end} style={{ position: 'fixed', inset: 0 }}>
      <Poe2Shell />
      {places
        ? createPortal(
            <div className="lv-side">
              <Band {...band} />
              <div className="content">{children}</div>
            </div>,
            places.main
          )
        : null}
      {places && band.end === 'apart'
        ? createPortal(<Square icon="browser" label="Navegador" />, places.icons)
        : null}
    </div>
  )
}
