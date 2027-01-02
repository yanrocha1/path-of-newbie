// The whole search over the game, where main would put it. The item, the ads and the game behind are
// invented: the outlines are ours and only mark where the bag and the stash are.
import {
  headOfItem,
  type AdjustedFound,
  type CopiedItemCard,
  type ForSale
} from '../../../../shared/poe2/copied-item'
import { asChosen, type AdjustLine } from '../../../../shared/poe2/trade'
import {
  placeColumn,
  placeWhole,
  type Rect,
  type SearchForm,
  type WholeView as Whole
} from '../../../../shared/poe2/windows/whole'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { textsIn } from '../i18n/texts'
import { Full, pause } from '../playing/pretend-app.fixture-data'
import {
  ads,
  asked,
  choseOf,
  FOUND,
  KEYS,
  linesIn,
  range,
  search,
  SEARCHED_CARD
} from '../settings/example-copy'
import { GameScene } from '../settings/GameScene'
import '../styles/every-look.css'
import { WholeView } from './WholeView'

const WITHOUT = KEYS.filter((key) => key !== 'mana')
const LESS: AdjustedFound = {
  worth: range(3, 4),
  chose: choseOf(WITHOUT, 10),
  total: 118,
  ads: ads(WITHOUT, 6)
}
const NONE: ForSale = {
  chose: choseOf(KEYS),
  total: 0,
  ads: [],
  tryWithout: 'mana'
}

const BAR = 48
/** What Windows leaves for the window with a taskbar: `&bar=bottom`, or top, left, right. */
function seenOf(game: Rect): Rect {
  const { x, y, width, height } = game
  switch (new URLSearchParams(location.search).get('bar')) {
    case 'bottom':
      return { x, y, width, height: height - BAR }
    case 'top':
      return { x, y: y + BAR, width, height: height - BAR }
    case 'left':
      return { x: x + BAR, y, width: width - BAR, height }
    case 'right':
      return { x, y, width: width - BAR, height }
    default:
      return game
  }
}

function Scene(props: {
  card?: Partial<CopiedItemCard>
  language?: 'pt' | 'en'
  is?: Partial<Whole>
  form?: SearchForm
  lines?: readonly AdjustLine[]
}): React.JSX.Element {
  const { card: of, language = 'pt', is, form = 'whole', lines } = props
  const game = { x: 0, y: 0, width: innerWidth, height: innerHeight }
  const seen = seenOf(game)
  const at =
    form === 'column'
      ? placeColumn(game, 0, seen)
      : placeWhole({ x: innerWidth * 0.8, y: innerHeight * 0.65 }, game, seen)
  const card = { ...SEARCHED_CARD, worth: range(4, 5), ...of }
  const chose = (card.adjusted?.found ?? card.forSale)?.chose
  const given = lines ?? linesIn(language)
  return (
    <div className="poe2">
      <GameScene game={game} texts={textsIn(language)}>
        <div
          data-seen=""
          style={{
            position: 'absolute',
            overflow: 'hidden',
            left: seen.x,
            top: seen.y,
            width: seen.width,
            height: seen.height
          }}
        >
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
              form,
              at: { ...at, x: at.x - seen.x, y: at.y - seen.y },
              shortcut: 'F9',
              card,
              lines: chose ? asChosen(given, chose) : given,
              unsought: null,
              ...is
            }}
          />
        </div>
      </GameScene>
    </div>
  )
}

const scene = (
  card?: Partial<CopiedItemCard>,
  more: Omit<Parameters<typeof Scene>[0], 'card'> = {}
) =>
  defineFixture({
    setup: () => {
      // The app answers, or the window would empty itself.
      Object.assign(globalThis, { poe2Glance: { look: async () => null, act: async () => {} } })
    },
    interact: pause,
    render: () => (
      <Full>
        <Scene {...(card && { card })} {...more} />
      </Full>
    )
  })

const UNASKED = { worth: undefined, forSale: undefined }
/** Nobody answered: the internet, or the site, is down. */
const unanswered = () => ({ is: 'failed', until: Date.now() + 45_000 }) as const
const FAILED = { worth: { ...unanswered(), search }, forSale: undefined } as const
const STOPPED = {
  worth: { is: 'stopped', until: Date.now() + 95_000, search },
  forSale: undefined
} as const

export const found = scene({ forSale: FOUND })
export const foundEnglish = scene({ forSale: FOUND }, { language: 'en' })
/** Some have a line that the item has not. */
const FOUND_MORE: ForSale = {
  ...FOUND,
  ads: FOUND.ads.map((ad, at) => ({
    ...ad,
    has: at < 4 ? Object.fromEntries(FOUND.chose.map(({ key, min }) => [key, min])) : ad.has,
    more:
      at % 3 === 1
        ? ['+45% à resistência a dano de caos', 'Velocidade de conjuração aumentada em 16%']
        : at === 3
          ? ['+31 de Inteligência']
          : []
  }))
}
export const foundMore = scene({ forSale: FOUND_MORE })
export const none = scene({ worth: { is: 'none', search }, forSale: NONE })
export const without = scene({ adjusted: { found: LESS } })
export const waiting = scene({ worth: { is: 'looking', search }, forSale: undefined })
export const queued = scene({
  forSale: FOUND,
  adjusted: { now: { is: 'queued', until: Date.now() + 9_000 } }
})
export const refused = scene({ ...STOPPED })
export const failed = scene(FAILED)
export const failedMine = scene({ forSale: FOUND, adjusted: { now: unanswered() } })
export const better = scene({
  adjusted: { found: { ...LESS, worth: { ...range(3, 3), why: 'only-worse' } } }
})
export const off = scene(UNASKED, { is: { unsought: 'off' } })
export const empty = scene(undefined, { is: { card: null } })

const column = { form: 'column' } as const
export const columnFound = scene({ forSale: FOUND }, column)
export const columnMore = scene({ forSale: FOUND_MORE }, column)
export const columnEnglish = scene({ forSale: FOUND }, { ...column, language: 'en' })
export const columnNone = scene({ worth: { is: 'none', search }, forSale: NONE }, column)
export const columnYours = scene({ adjusted: { found: LESS } }, column)
export const columnWaiting = scene({ worth: { is: 'looking', search }, forSale: undefined }, column)
export const columnRefused = scene({ ...STOPPED }, column)
export const columnFailed = scene(FAILED, column)
export const columnFailedMine = scene({ forSale: FOUND, adjusted: { now: unanswered() } }, column)
export const columnOff = scene(UNASKED, { ...column, is: { unsought: 'off' } })

/** Copied twice: the simple card, which says it was kept, has no place while this is open. */
const JEWEL = 'Item Class: Jewels\nRarity: Rare\nDoom Star\nEmerald\n--------\nItem Level: 80'
const put = { is: 'kept', slot: 'Jewel 1', instead: [], already: false, character: null } as const
const KEPT = { text: JEWEL, head: headOfItem(JEWEL), forSale: FOUND, kept: put } as const
const SWAPPED = {
  forSale: FOUND,
  kept: { ...put, slot: 'Ring 1', instead: ['Invented Old Loop'] }
} as const
export const keptJewel = scene(KEPT)
export const keptPiece = scene(SWAPPED, { language: 'en' })
export const columnKeptJewel = scene(KEPT, column)
export const columnKeptAgain = scene({ ...KEPT, kept: { ...put, renewed: true } }, column)
export const columnKeptPiece = scene(SWAPPED, { ...column, language: 'en' })
export const columnJewelLimit = scene({ ...KEPT, kept: { is: 'not-kept', why: 'limit' } }, column)

/** A weapon with runes and more: as many lines as an item gets. */
const MORE = [
  ['Dano Físico aumentado em 156%', 156],
  ['Adiciona 21 a 38 de Dano Físico', 29.5],
  ['Adiciona 9 a 17 de Dano de Fogo', 13],
  ['Velocidade de Ataque aumentada em 14%', 14],
  ['+3,2% à Chance de Acerto Crítico', 3.2],
  ['+240 de Precisão', 240],
  ['Ganha 12 de Vida por Inimigo Abatido', 12],
  ['Causa Atordoamento com 22% mais facilidade', 22]
] as const
const MANY = [
  ...linesIn('pt'),
  ...MORE.map(([says, value], at) => ({
    key: `more-${at}`,
    says: [says],
    value,
    min: value,
    counted: true
  }))
]
const FOUND_MANY = {
  ...FOUND,
  chose: [
    ...FOUND.chose,
    ...MORE.map(([says, value], at) => ({ key: `more-${at}`, says: [says], min: value }))
  ],
  ads: FOUND.ads.map((ad, at) => ({
    ...ad,
    has: {
      ...ad.has,
      ...Object.fromEntries(MORE.map(([, value], of) => [`more-${of}`, value + ((at * of) % 4)]))
    }
  }))
}
export const columnMany = scene({ forSale: FOUND_MANY }, { ...column, lines: MANY })

/** The value came from a search that asks for some of the lines, and not all of these have them all. */
export const foundLess = scene({
  forSale: {
    ...FOUND,
    chose: choseOf(WITHOUT),
    ads: ads(WITHOUT).map((ad, at) => {
      const { cold, ...has } = ad.has
      return at % 3 === 2
        ? { ...ad, has, lacks: ['cold'] }
        : { ...ad, has: { ...has, cold: cold! } }
    })
  }
})
/** What it came from is not known any more. */
export const lost = scene({ forSale: null })

/** None of these asks for the value: it counts others too. */
const ABOVE: Partial<CopiedItemCard> = {
  worth: { ...asked(29, 31), trust: 'medium', why: 'few-alike' },
  forSale: FOUND
}
export const above = scene(ABOVE)
export const aboveEnglish = scene(ABOVE, { language: 'en' })
/** From that up, with the ads on both sides of it: nothing says it is between them. */
const LEAST: Partial<CopiedItemCard> = {
  worth: { ...asked(4.5, 4.5), trust: 'low', why: 'few-alike', atLeast: true },
  forSale: FOUND
}
export const least = scene(LEAST)
export const leastEnglish = scene(LEAST, { language: 'en' })
export const columnLeast = scene(LEAST, column)
export const columnLeastEnglish = scene(LEAST, { ...column, language: 'en' })
/** Up to that, with the ads on both sides of it too. */
const MOST: Partial<CopiedItemCard> = {
  worth: { ...asked(4.5, 4.5), trust: 'low', why: 'old-ads', atMost: true },
  forSale: FOUND
}
export const most = scene(MOST)
export const mostEnglish = scene(MOST, { language: 'en' })
export const columnMost = scene(MOST, column)
export const columnMostEnglish = scene(MOST, { ...column, language: 'en' })
export const columnAbove = scene(ABOVE, column)
export const columnAboveEnglish = scene(ABOVE, { ...column, language: 'en' })

/** The value above is the average of the name, and the list is of the search. */
const OF_NAME: Partial<CopiedItemCard> = {
  head: { ...SEARCHED_CARD.head, rarity: 'unique' },
  worth: { is: 'none', search },
  price: {
    is: 'price',
    amount: 7,
    currency: 'divine',
    also: [],
    uncertain: false,
    at: Date.now(),
    league: 'Pretend League'
  },
  forSale: NONE
}
export const ofName = scene(OF_NAME)
export const columnOfName = scene(OF_NAME, column)
export const columnOfNameEnglish = scene(OF_NAME, { ...column, language: 'en' })
