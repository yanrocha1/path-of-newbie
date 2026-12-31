// The whole search over the game, where main would put it. The item, the ads and the game behind are
// invented: the outlines are ours and only mark where the bag and the stash are.
import type { AdjustedFound, CopiedItemCard } from '../../../../shared/poe2/copied-item'
import { asChosen, everyLine, type AdjustLine } from '../../../../shared/poe2/trade'
import {
  placeColumn,
  placeWhole,
  type SearchForm,
  type WholeView as Whole
} from '../../../../shared/poe2/windows/whole'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { textsIn } from '../i18n/texts'
import { Full, pause } from '../playing/pretend-app.fixture-data'
import {
  ads,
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
  form?: SearchForm
  lines?: readonly AdjustLine[]
}): React.JSX.Element {
  const { adjusted, language = 'pt', is, form = 'whole', lines } = props
  const game = { x: 0, y: 0, width: innerWidth, height: innerHeight }
  const card = { ...SEARCHED_CARD, ...(adjusted && { adjusted }) }
  const given = lines ?? linesIn(language)
  return (
    <div className="poe2">
      <GameScene game={game} texts={textsIn(language)}>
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
              form,
              at:
                form === 'column'
                  ? placeColumn(game)
                  : placeWhole({ x: innerWidth * 0.8, y: innerHeight * 0.65 }, game),
              shortcut: 'F9',
              card,
              lines: adjusted?.found ? asChosen(given, adjusted.found.chose) : given,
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
/** Some have a line that the item has not. */
const FOUND_MORE: AdjustedFound = {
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
export const foundMore = scene({ found: FOUND_MORE })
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

const column = { form: 'column' } as const
export const columnFound = scene({ found: FOUND }, column)
export const columnMore = scene({ found: FOUND_MORE }, column)
export const columnEnglish = scene({ found: FOUND }, { ...column, language: 'en' })
export const columnNone = scene({ found: NONE }, column)
export const columnWaiting = scene({ now: { is: 'looking' } }, column)
export const columnRefused = scene({ now: { is: 'stopped', until: Date.now() + 95_000 } }, column)
export const columnOff = scene(undefined, { ...column, is: { unsought: 'off' } })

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
  ...everyLine(
    MORE.map(([says, value], at) => ({
      key: `more-${at}`,
      says: [says],
      value,
      min: value,
      counted: false
    }))
  )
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
export const columnMany = scene({ found: FOUND_MANY }, { ...column, lines: MANY })
