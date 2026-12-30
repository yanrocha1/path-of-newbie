// How near its best a copied piece is, in the app, in its corner and over the game. Everything is invented.
import type { CopiedItemCard } from '../../../../shared/poe2/copied-item'
import { CURRENT_TRADE_LEAGUE, type CopiedWorth } from '../../../../shared/poe2/trade'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { overTheGame } from '../glance/over-the-game.fixture-data'
import { textsIn } from '../i18n/texts'
import { CARD, Full, inApp, number, pause } from '../playing/pretend-app.fixture-data'
import { CopiedItem } from './CopiedItem'

type Range = Extract<CopiedWorth, { is: 'range' }>
const FLOOR: Range = {
  is: 'range',
  total: 212,
  sellers: 10,
  at: new Date().setHours(14, 32),
  league: CURRENT_TRADE_LEAGUE,
  search: {
    status: { option: 'securable' },
    stats: [],
    filters: { type_filters: { filters: {} } }
  },
  low: 5,
  high: 5,
  currency: 'chaos',
  also: [{ low: 90, high: 90, currency: 'exalted' }],
  trust: 'low',
  why: 'near-best',
  atLeast: true
}
type Piece = {
  readonly kind: 'helmet' | 'body' | 'boots'
  readonly itemClass: string
  readonly name: string
  readonly base: string
  readonly shows: string
  readonly mods: string
}
const card = (piece: Piece, worth: CopiedWorth): CopiedItemCard => ({
  ...CARD,
  id: `share-${piece.kind}`,
  head: { name: piece.name, base: piece.base, kind: piece.kind, rarity: 'rare', unusable: false },
  text: `Item Class: ${piece.itemClass}\nRarity: Rare\n${piece.name}\n${piece.base}\n--------\nQuality: +20% (augmented)\n${piece.shows}\n--------\nItem Level: 82\n--------\n${piece.mods}`,
  asksWorth: true,
  worth,
  result: CARD.result && {
    ...CARD.result,
    answer: 'not-better',
    why: null,
    needs: [],
    also: null,
    missed: [],
    moreWorse: 0,
    reasons: [number('life', 1420, 1351), number('fire', 75, 58)]
  }
})
const HELMET = card(
  {
    kind: 'helmet',
    itemClass: 'Helmets',
    name: 'Pretend Cowl',
    base: 'Ancestral Tiara',
    shows: 'Energy Shield: 480 (augmented)',
    mods: '+62 to maximum Energy Shield\n91% increased Energy Shield'
  },
  FLOOR
)
const CLOSED: Range = {
  ...FLOOR,
  high: 7,
  also: [{ low: 90, high: 126, currency: 'exalted' }],
  trust: 'medium',
  why: 'some-spread',
  atLeast: undefined
}
const MAIL = card(
  {
    kind: 'body',
    itemClass: 'Body Armours',
    name: 'Pretend Shell',
    base: 'Death Mail',
    shows: 'Armour: 1240 (augmented)\nEvasion Rating: 1150 (augmented)',
    mods: '84% increased Armour and Evasion\n+92 to maximum Life'
  },
  CLOSED
)
const BOOTS = card(
  {
    kind: 'boots',
    itemClass: 'Boots',
    name: 'Pretend Track',
    base: 'Runeforged Dragonscale Boots',
    shows: 'Evasion Rating: 610 (augmented)',
    mods: '30% increased Movement Speed\n+80 to maximum Life'
  },
  { is: 'looking', search: FLOOR.search }
)

const nothing = (): void => {}
const alone = (shown: CopiedItemCard, language: 'pt' | 'en' = 'pt') =>
  defineFixture({
    interact: pause,
    render: () => (
      <Full>
        <div
          className="poe2"
          style={{ display: 'grid', minHeight: '100vh', placeItems: 'center', padding: 24 }}
        >
          <div style={{ width: 460, border: '1px solid var(--poe2-frame)' }}>
            <CopiedItem
              card={shown}
              texts={textsIn(language)}
              onAsk={nothing}
              onSearch={nothing}
              onCheck={nothing}
              onClose={nothing}
            />
          </div>
        </div>
      </Full>
    )
  })

export const helmet = alone(HELMET)
export const helmetEnglish = alone(HELMET, 'en')
export const mail = alone(MAIL)
export const mailEnglish = alone(MAIL, 'en')
export const boots = alone(BOOTS)
export const overHelmet = overTheGame(HELMET, 'dark')
export const overMail = overTheGame(MAIL, 'dark')
export const overBoots = overTheGame(BOOTS, 'dark')
export const overBootsEnglish = overTheGame(BOOTS, 'dark', 'en')
export const cornerHelmet = inApp({ tab: 'build', isNew: true, card: HELMET })
export const cornerMail = inApp({ tab: 'build', isNew: true, card: MAIL })
export const cornerBoots = inApp({ tab: 'build', isNew: true, card: BOOTS })
export const cornerBootsEnglish = inApp({ tab: 'build', isNew: true, language: 'en', card: BOOTS })
export const playingHelmet = inApp({ tab: 'playing', isNew: true, card: HELMET })
export const playingMail = inApp({ tab: 'playing', isNew: true, card: MAIL })
