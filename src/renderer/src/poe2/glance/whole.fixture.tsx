// The whole search over the game, where main would put it. The item, the ads and the game behind are
// invented: the outlines are ours and only mark what the game keeps for itself.
import type { AdjustedFound, CopiedItemCard } from '../../../../shared/poe2/copied-item'
import {
  asChosen,
  CURRENT_TRADE_LEAGUE,
  everyLine,
  leastWith,
  type AdjustedAd,
  type AdjustLine
} from '../../../../shared/poe2/trade'
import { placeWhole, type WholeView as Whole } from '../../../../shared/poe2/windows/whole'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { CARD, Full, pause } from '../playing/pretend-app.fixture-data'
import '../styles/every-look.css'
import '../styles/poe2-over.css'
import '../styles/poe2-whole-over.css'
import { WholeView } from './WholeView'

const MINUTE = 60_000
type Said = { readonly pt: string; readonly en: string }
const line = (key: string, says: Said, value: number | null, more: Partial<AdjustLine> = {}) => ({
  key,
  says,
  value,
  more
})
const LINES = [
  line('resistance', { pt: '', en: '' }, 72, { number: 'resistance' }),
  line('life', { pt: '+93 de Vida máxima', en: '+93 to maximum Life' }, 93),
  line('fire', { pt: '+38% à Resistência a Fogo', en: '+38% to Fire Resistance' }, 38, {
    within: 'resistance'
  }),
  line('cold', { pt: '+34% à Resistência a Gelo', en: '+34% to Cold Resistance' }, 34, {
    within: 'resistance'
  }),
  line(
    'flat',
    {
      pt: 'Adiciona 11 a 19 de Dano Físico a Ataques',
      en: 'Adds 11 to 19 Physical Damage to Attacks'
    },
    15,
    { isMiddle: true }
  ),
  line('dexterity', { pt: '+27 de Destreza', en: '+27 to Dexterity' }, 27),
  line(
    'mana',
    { pt: 'Regeneração de Mana aumentada em 12%', en: '12% increased Mana Regeneration Rate' },
    12
  ),
  line(
    'cannot',
    {
      pt: 'Uma linha inventada que o app não conhece',
      en: 'An invented line the app does not know'
    },
    null,
    { cannot: true, isUnread: true }
  )
]
const linesIn = (language: 'pt' | 'en'): readonly AdjustLine[] =>
  everyLine(
    LINES.map(({ key, says, value, more }) => ({
      key,
      says: says.pt ? [says[language]] : [],
      value,
      min: value,
      counted: false,
      ...more
    }))
  )

const HAS = [
  [93, 38, 34, 15, 27, 12],
  [101, 38, 36, 16, 29, 14],
  [95, 41, 34, 15, 31, 12],
  [93, 40, 39, 17.5, 27, 18],
  [108, 38, 35, 15, 30, 13],
  [97, 44, 34, 18, 28, 21],
  [99, 39, 41, 15.5, 33, 12],
  [104, 42, 37, 16, 27, 16],
  [112, 38, 40, 19, 35, 15],
  [118, 45, 42, 18.5, 32, 24]
]
const KEYS = ['life', 'fire', 'cold', 'flat', 'dexterity', 'mana']
const PRICES = [4, 4, 5, 5, 6, 7, 8, 10, 12, 20]
const ads = (keys: readonly string[], less = 0): readonly AdjustedAd[] =>
  PRICES.map((amount, at) => ({
    amount: amount - (less > 0 ? 1 : 0),
    currency: 'divine',
    listedAt: Date.now() - [3, 41, 95, 260, 340, 700, 1500, 1900, 4400, 7300][at]! * MINUTE,
    itemLevel: [82, 81, 79, 84, 82, 80, 78, 83, 82, 85][at]!,
    has: Object.fromEntries(
      KEYS.flatMap((key, of) =>
        keys.includes(key)
          ? [
              [
                key,
                at === 3 && key === 'flat'
                  ? null
                  : // Never under what was asked for: the site would not have given it.
                    Math.max(
                      HAS[at]![of]! - ((at * 5 + of * 3) % (less + 1)),
                      less > 0 ? leastWith(HAS[0]![of]!, 10) : HAS[0]![of]!
                    )
              ]
            ]
          : []
      )
    )
  }))

const search = {
  status: { option: 'securable' },
  stats: [],
  filters: { type_filters: { filters: {} } }
} as const
const range = (low: number, high: number) =>
  ({
    is: 'range',
    low,
    high,
    currency: 'divine',
    total: 23,
    at: 0,
    league: CURRENT_TRADE_LEAGUE,
    search,
    // It has a line the app does not know.
    atLeast: true,
    trust: 'low',
    why: 'unknown-mod',
    sellers: 9
  }) as const
const choseOf = (keys: readonly string[], slack: 0 | 10 | 20 = 0): AdjustedFound['chose'] =>
  linesIn('pt')
    .filter(({ key }) => keys.includes(key))
    .map(({ key, says, value }) => ({ key, says, min: value && leastWith(value, slack) }))

const CARD_WHOLE: CopiedItemCard = {
  ...CARD,
  id: 'whole',
  whole: true,
  head: { name: 'Doom Loop', base: 'Sapphire Ring', kind: 'ring', rarity: 'rare', unusable: false },
  price: undefined,
  worth: undefined,
  asksWorth: undefined
} as CopiedItemCard
const FOUND: AdjustedFound = {
  worth: range(4, 5),
  chose: choseOf(KEYS),
  total: 23,
  ads: ads(KEYS)
}
const WITHOUT = KEYS.filter((key) => key !== 'mana')
const LESS: AdjustedFound = {
  worth: range(3, 4),
  chose: choseOf(WITHOUT, 10),
  total: 118,
  ads: ads(WITHOUT, 6)
}
const NONE: AdjustedFound = {
  worth: { is: 'none', search },
  chose: choseOf(KEYS),
  total: 0,
  ads: [],
  tryWithout: 'mana'
}

function Scene(props: {
  adjusted?: CopiedItemCard['adjusted']
  language?: 'pt' | 'en'
  is?: Partial<Whole>
}): React.JSX.Element {
  const { adjusted, language = 'pt', is } = props
  const game = { x: 0, y: 0, width: innerWidth, height: innerHeight }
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
  const card = { ...CARD_WHOLE, ...(adjusted && { adjusted }) }
  const lines = linesIn(language)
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
      {/* The bag of the game, with the item in it. */}
      <div
        className="pretend-game"
        style={{
          ...outline,
          right: 60 * unit,
          bottom: 250 * unit,
          width: 560 * unit,
          height: 240 * unit
        }}
      />
      <div style={{ position: 'absolute', inset: 0 }}>
        <WholeView
          snapshot={null}
          language={language}
          opacity={100}
          clicksPass={false}
          alwaysPass={false}
          shortcut="F8"
          shortcutTaken={false}
          question={{ id: '', text: '', state: null, elsewhere: null }}
          copied={null}
          lastCopied={null}
          secondChat={false}
          whole={{
            at: placeWhole({ x: innerWidth * 0.8, y: innerHeight * 0.65 }, game),
            shortcut: 'F9',
            card,
            lines: adjusted?.found ? asChosen(lines, adjusted.found.chose) : lines,
            unsought: null,
            ...is
          }}
        />
      </div>
    </div>
  )
}

const scene = (
  adjusted?: CopiedItemCard['adjusted'],
  more: Omit<Parameters<typeof Scene>[0], 'adjusted'> = {}
) =>
  defineFixture({
    setup: () => {
      // The app answers, or the window would empty itself.
      Object.assign(globalThis, { poe2Glance: { look: async () => null, act: async () => {} } })
    },
    interact: pause,
    render: () => (
      <Full>
        <Scene adjusted={adjusted} {...more} />
      </Full>
    )
  })

export const found = scene({ found: FOUND })
export const foundEnglish = scene({ found: FOUND }, { language: 'en' })
export const none = scene({ found: NONE })
export const without = scene({ found: LESS })
export const waiting = scene({ now: { is: 'looking' } })
export const queued = scene({ found: FOUND, now: { is: 'queued', until: Date.now() + 9_000 } })
export const refused = scene({ now: { is: 'stopped', until: Date.now() + 95_000 } })
export const better = scene({
  found: { ...LESS, worth: { ...range(3, 3), why: 'only-worse' } }
})
export const off = scene(undefined, { is: { unsought: 'off' } })
export const empty = scene(undefined, { is: { card: null } })
