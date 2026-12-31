// The copied card in each place it appears, with the three items that take the most room.
import type { CopiedItemCard } from '../../../../shared/poe2/copied-item'
import { defineFixture } from '../../component-fixtures/component-fixture'
// oxlint-disable-next-line no-restricted-imports -- the same window, for another proof page.
import { scene } from '../chat/ChatPanel.fixture'
import { overTheGame } from '../glance/over-the-game.fixture-data'
import { Full, inApp, pause, prepare } from '../playing/pretend-app.fixture-data'
import { Fed, QUIET } from '../playing/pretend-window.fixture-data'
import { HELMET, RING, UNIQUE } from './card-forms.fixture-data'

type Language = 'pt' | 'en'
const chat = (card: CopiedItemCard, isNew: boolean, language: Language = 'pt') =>
  scene({
    language,
    ...(isNew ? { selection: { kind: 'new' } as const } : {}),
    main: { poe2CopiedItem: { get: async () => ({ on: true, broken: false, card }) } }
  })
const mini = (card: CopiedItemCard) =>
  defineFixture({
    setup: () => prepare({ card }),
    interact: pause,
    render: () => (
      <Full>
        <Fed view="mini" chat={QUIET} card={card} />
      </Full>
    )
  })

export const closedRing = chat(RING, true)
export const closedDefence = chat(HELMET, true)
export const closedDefenceEnglish = chat(HELMET, true, 'en')
export const closedUnique = chat(UNIQUE, true)
export const lineRing = chat(RING, false)
export const lineDefence = chat(HELMET, false)
export const lineDefenceEnglish = chat(HELMET, false, 'en')
export const lineUnique = chat(UNIQUE, false)
export const buildRing = inApp({ tab: 'build', isNew: true, card: RING })
export const buildDefence = inApp({ tab: 'build', isNew: true, card: HELMET })
export const buildUnique = inApp({ tab: 'build', isNew: true, card: UNIQUE })
export const treeRing = inApp({ tab: 'tree', isNew: true, card: RING })
export const treeDefence = inApp({ tab: 'tree', isNew: true, card: HELMET })
export const treeUnique = inApp({ tab: 'tree', isNew: true, card: UNIQUE })
export const playingRing = inApp({ isNew: true, card: RING })
export const playingDefence = inApp({ isNew: true, card: HELMET })
export const playingUnique = inApp({ isNew: true, card: UNIQUE })
export const miniRing = mini(RING)
export const miniDefence = mini(HELMET)
export const miniUnique = mini(UNIQUE)
export const overRing = overTheGame(RING, 'dark')
export const overDefence = overTheGame(HELMET, 'dark')
export const overUnique = overTheGame(UNIQUE, 'dark')
