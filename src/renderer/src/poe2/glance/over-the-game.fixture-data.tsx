// The answer over the game, where main would put it. The place behind it is invented.
import type { CopiedItemCard } from '../../../../shared/poe2/copied-item'
import { OVER_SIZE, placeBesideCursor } from '../../../../shared/poe2/windows/over-place'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { Full, pause } from '../playing/pretend-app.fixture-data'
import '../styles/poe2-theme.css'
import '../styles/poe2-base.css'
import '../styles/poe2-controls.css'
import { OverView } from './OverView'

const TASKBAR = 48

const BEHIND = {
  light:
    'radial-gradient(circle at 25% 30%, #fff9e6 0 9%, transparent 32%), radial-gradient(circle at 78% 66%, #ffe9b8 0 7%, transparent 28%), repeating-linear-gradient(118deg, #e9ddbf 0 46px, #d9c9a2 46px 92px, #f3ead2 92px 130px)',
  dark: 'radial-gradient(circle at 24% 34%, #4a2c16 0 4%, transparent 26%), radial-gradient(circle at 80% 70%, #14283a 0 6%, transparent 30%), repeating-linear-gradient(118deg, #0d0c0d 0 46px, #151318 46px 92px, #09090b 92px 130px)'
}

/** A made-up bag, so that the pointer has an item to be over. */
function Bag({ x, y, on }: { x: number; y: number; on: keyof typeof BEHIND }): React.JSX.Element {
  const line = on === 'light' ? '#8f7c52' : '#3a3438'
  const cell = 52
  return (
    <div
      className="pretend-game"
      style={{
        position: 'absolute',
        left: x - cell * 4.5,
        top: y - cell * 2.5,
        width: cell * 10,
        height: cell * 5,
        border: `1px solid ${line}`,
        background: `repeating-linear-gradient(90deg, ${line} 0 1px, transparent 1px ${cell}px), repeating-linear-gradient(${line} 0 1px, transparent 1px ${cell}px), ${on === 'light' ? '#cdbb8e' : '#121013'}`
      }}
    />
  )
}

function Scene(props: {
  card: CopiedItemCard
  on: keyof typeof BEHIND
  language: 'pt' | 'en'
}): React.JSX.Element {
  const area = { x: 0, y: 0, width: innerWidth, height: innerHeight - TASKBAR }
  const cursor = { x: Math.round(innerWidth * 0.8), y: Math.round(innerHeight * 0.62) }
  const { x, y, width, height } = placeBesideCursor(cursor, area, OVER_SIZE)
  return (
    <div style={{ position: 'absolute', inset: 0, background: BEHIND[props.on] }}>
      <Bag {...cursor} on={props.on} />
      <div style={{ position: 'absolute', left: x, top: y, width, height }}>
        <OverView
          snapshot={null}
          language={props.language}
          opacity={100}
          clicksPass
          alwaysPass
          shortcut="F8"
          shortcutTaken={false}
          question={{ id: '', text: '', state: null, elsewhere: null }}
          copied={props.card}
          lastCopied={null}
          secondChat={false}
        />
      </div>
      <svg
        style={{ position: 'absolute', left: cursor.x, top: cursor.y }}
        width="20"
        height="28"
        viewBox="0 0 20 28"
      >
        <path d="M1 1v21l5-5 4 9 4-2-4-8h8z" fill="#fff" stroke="#000" strokeWidth="1.5" />
      </svg>
    </div>
  )
}

export const overTheGame = (
  card: CopiedItemCard,
  on: keyof typeof BEHIND,
  language: 'pt' | 'en' = 'pt'
) =>
  defineFixture({
    interact: pause,
    render: () => (
      <Full>
        <Scene card={card} on={on} language={language} />
      </Full>
    )
  })
