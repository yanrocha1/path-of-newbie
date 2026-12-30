// The panel over the game, where main would put it, alone and with the card. Invented items; the outlines
// are ours and only mark what the game keeps for itself.
import type { CopiedItemCard, LastValue } from '../../../../shared/poe2/copied-item'
import { CURRENT_TRADE_LEAGUE, type CopiedWorth } from '../../../../shared/poe2/trade'
import { OVER_SIZE, placeBesideCursor } from '../../../../shared/poe2/windows/over-place'
import type { PanelCorner, PanelView } from '../../../../shared/poe2/windows/panel'
import { aroundBoth, placeApart, placePanel } from '../../../../shared/poe2/windows/panel-place'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { CARD, Full, pause } from '../playing/pretend-app.fixture-data'
import '../styles/every-look.css'
import '../styles/poe2-over.css'
import '../styles/poe2-panel-over.css'
import { OverView } from './OverView'

const MINUTE = 60_000
type Range = Extract<CopiedWorth, { is: 'range' }>
const range = (low: number, high: number, more: Partial<Range> = {}): Range => ({
  is: 'range',
  low,
  high,
  currency: 'divine',
  also: [
    { low: low * 20, high: high * 20, currency: 'chaos' },
    { low: low * 240, high: high * 240, currency: 'exalted' }
  ],
  total: 64,
  at: 0,
  league: CURRENT_TRADE_LEAGUE,
  search: { status: { option: 'securable' }, type: '', stats: [], filters: {} } as never,
  trust: 'medium',
  why: 'some-spread',
  sellers: 9,
  ...more
})
const item = (
  id: string,
  name: string,
  base: string,
  kind: NonNullable<LastValue['card']['head']['kind']>,
  worth: Range
): LastValue => ({
  card: {
    ...CARD,
    id,
    head: { name, base, kind, rarity: 'rare', unusable: false },
    price: undefined,
    worth
  } as LastValue['card'],
  at: Date.now() - 5 * MINUTE,
  league: CURRENT_TRADE_LEAGUE
})
const LAST = item('one', 'Doom Loop', 'Sapphire Ring', 'ring', range(2, 3))
const BEFORE = [
  item('two', 'Amber Charm', 'Gold Amulet', 'amulet', range(5, 7)),
  item(
    'three',
    'Rawhide Knot of the Long Winter',
    'Rawhide Belt',
    'belt',
    range(14, 18, { currency: 'chaos', also: [], trust: 'high', why: 'many-near' })
  ),
  item(
    'four',
    'Dusk Step',
    'Rough Boots',
    'boots',
    range(3, 3, { currency: 'chaos', also: [], trust: 'low', why: 'set-apart', atLeast: true })
  )
]
const FULL: Omit<PanelView, 'corner' | 'inset' | 'height' | 'scale'> = {
  shortcut: 'F6',
  copies: true,
  last: LAST,
  unsought: null,
  isAdjusted: false,
  isDearestFirst: true,
  rates: { divine: 240, chaos: 12, at: new Date().setHours(0, 10, 0, 0) },
  before: BEFORE,
  next: {
    is: 'point',
    name: 'Breath of Fire',
    line: 'Damage Penetrates 15% Fire Resistance',
    isDoubt: false
  }
}
const EMPTY: typeof FULL = {
  ...FULL,
  last: null,
  rates: null,
  before: [],
  next: { is: 'no-build' }
}
/** All that can be long, at once. */
const LONGEST: typeof FULL = {
  ...FULL,
  last: item(
    'long',
    'Rawhide Knot of the Long Winter Night',
    'Expert Laced Boots of the Far North',
    'boots',
    range(30, 60, { atLeast: true, trust: 'low', why: 'set-apart', total: 1234 })
  ),
  next: {
    is: 'point',
    name: 'Breath of the Very Long Winter Night',
    line: 'The build was made for an older tree, so some of these points may be somewhere else or may not exist any longer',
    isDoubt: true,
    sets: { set: 1, also: { name: 'Breath of Ice', set: 2 } }
  }
}

function Scene(props: {
  view: typeof FULL
  corner: PanelCorner
  language: 'pt' | 'en'
  card: CopiedItemCard | null
}): React.JSX.Element {
  const { view, corner, language, card } = props
  const area = { x: 0, y: 0, width: innerWidth, height: innerHeight }
  const place = placePanel(corner, area, area)
  const cursor = { x: Math.round(innerWidth * 0.3), y: Math.round(innerHeight * 0.6) }
  const at = card && placeApart(placeBesideCursor, cursor, area, OVER_SIZE, place.seen)
  const box = aroundBoth(place.part, at) ?? place.part
  const unit = innerHeight / 1080
  const outline = {
    position: 'absolute',
    boxSizing: 'border-box',
    border: '1px dashed #6b5c50'
  } as const
  const orb = {
    ...outline,
    width: 216 * unit,
    height: 216 * unit,
    bottom: 12 * unit,
    borderRadius: '50%'
  }
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        background:
          'radial-gradient(circle at 24% 34%, #4a2c16 0 4%, transparent 26%), repeating-linear-gradient(118deg, #0d0c0d 0 46px, #151318 46px 92px, #09090b 92px 130px)'
      }}
    >
      <div className="pretend-game" style={{ ...orb, left: 12 * unit }} />
      <div className="pretend-game" style={{ ...orb, right: 12 * unit }} />
      <div
        className="pretend-game"
        style={{
          ...outline,
          right: 24 * unit,
          top: 24 * unit,
          width: 336 * unit,
          height: 288 * unit
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: box.x,
          top: box.y,
          width: box.width,
          height: box.height
        }}
      >
        <OverView
          snapshot={null}
          language={language}
          opacity={100}
          clicksPass
          alwaysPass
          shortcut="F8"
          shortcutTaken={false}
          question={{ id: '', text: '', state: null, elsewhere: null }}
          copied={at ? card : null}
          lastCopied={null}
          secondChat={false}
          cardAt={at ? { ...at, x: at.x - box.x, y: at.y - box.y } : null}
          panel={{
            ...view,
            before: view.before.slice(0, place.rows),
            corner,
            inset: place.inset,
            height: place.seen.height,
            scale: place.scale
          }}
        />
      </div>
    </div>
  )
}

const over = (
  view: typeof FULL,
  corner: PanelCorner = 'left-top',
  language: 'pt' | 'en' = 'pt',
  card: CopiedItemCard | null = null
) =>
  defineFixture({
    interact: pause,
    render: () => (
      <Full>
        <Scene view={view} corner={corner} language={language} card={card} />
      </Full>
    )
  })

export const full = over(FULL)
export const fullEnglish = over(FULL, 'left-top', 'en')
/** Nothing was looked for, and the ones before it are of other days. */
const UNSOUGHT: typeof FULL = {
  ...FULL,
  last: { card: { ...LAST.card, worth: undefined }, at: null },
  unsought: 'off',
  rates: null,
  isDearestFirst: false,
  before: BEFORE.map((one, days) => ({ ...one, at: one.at - days * 24 * 60 * MINUTE }))
}
export const searchOff = over(UNSOUGHT)
export const searchOffEnglish = over(UNSOUGHT, 'left-top', 'en')
export const untold = over({ ...UNSOUGHT, unsought: 'untold' })
export const adjusted = over({ ...FULL, isAdjusted: true })
export const adjustedEnglish = over({ ...FULL, isAdjusted: true }, 'left-top', 'en')
export const empty = over(EMPTY)
export const emptyEnglish = over(EMPTY, 'left-top', 'en')
export const longest = over(LONGEST)
export const longestEnglish = over(LONGEST, 'left-top', 'en')
export const rightTop = over(FULL, 'right-top')
export const leftBottom = over(FULL, 'left-bottom')
export const rightBottom = over(FULL, 'right-bottom')
export const withCard = over(FULL, 'left-top', 'pt', {
  ...CARD,
  id: LAST.card.id,
  head: LAST.card.head,
  asksWorth: true,
  worth: range(2, 3)
})
