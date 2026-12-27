// The pictures of the person's pieces, and of what the build only writes about. Pieces, texts and
// drawings are invented: no picture of the game.
import type { Poe2Build, Poe2PlannerNote } from '../../../../shared/poe2/build'
import { summariseBuild } from '../../../../shared/poe2/build/build-summary'
import { savedSelection } from '../../../../shared/poe2/build/build-view'
import { headOfItem } from '../../../../shared/poe2/copied-item'
import { NO_PIECES, type OwnPieces, type OwnSlot } from '../../../../shared/poe2/live'
import { defineFixture } from '../../component-fixtures/component-fixture'
import bigBuild from '../build/big-planner-build.fixture-data.json'
import { chooseSets, useBuild } from '../build/current-build'
import type { Offer, ShoppingList, ShoppingPiece } from '../../../../shared/poe2/shopping'
import type { SwapCard } from '../../../../shared/poe2/swap'
import { showPlanner } from '../playing/planner-file.fixture-data'
import { Full, pause, type Story } from '../playing/pretend-app.fixture-data'
import { pretendAlso } from '../playing/pretend-main.fixture-data'
import { Fed, QUIET } from '../playing/pretend-window.fixture-data'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { Poe2Shell } from '../shell/Poe2Shell'
import { SwapSides } from '../swap/SwapSides'
import { madeUp } from './made-up-picture.fixture-data'
import { picturesAre } from './picture-door'

const text = (itemClass: string, head: string): string =>
  `Item Class: ${itemClass}\nRarity: ${head}\n--------\nItem Level: 30`

/** As main reads the texts it keeps: every rarity, and two not identified. */
const WORN = Object.entries({
  'Weapon 1': text('Bows', 'Magic\nHeavy Crude Bow of the Fox'),
  Helmet: text('Helmets', 'Rare\nInvented Veil\nIron Crown'),
  Gloves: text('Gloves', 'Rare\nStitched Gloves'),
  Boots: text('Boots', 'Normal\nStraw Sandals'),
  Belt: text('Belts', 'Unique\nHeadhunter\nHeavy Belt'),
  'Ring 1': text('Rings', 'Magic\nRuby Ring of the Fox'),
  'Flask 1': text('Life Flasks', 'Magic\nDense Giant Life Flask')
}).map(([slot, one]) => ({ slot: slot as OwnSlot, ...headOfItem(one) }))
const PIECES: OwnPieces = { ...NO_PIECES, worn: WORN, canUndo: true, everyone: WORN.length }

const note = (about: string, words: string): Poe2PlannerNote => ({
  kind: 'item',
  about,
  from: 1,
  to: 100,
  trust: 'untrusted-third-party',
  text: words
})
const NOTES = [
  note('Weapon 1', 'Shortbow with physical damage'),
  note('Amulet', 'Jade Amulet, then any life'),
  note('Helmet', 'Life first'),
  note('Belt', 'Rawhide Belt or Linen Belt'),
  note('Flask 1', 'The one that heals at once'),
  note('Flask 2', 'Fast recovery')
]
const PLANNER = bigBuild as unknown as Poe2Build
const WRITTEN: Poe2Build = {
  ...PLANNER,
  source:
    PLANNER.source.kind === 'planner'
      ? { ...PLANNER.source, plan: { ...PLANNER.source.plan, notes: NOTES } }
      : PLANNER.source
}

const offer = (name: string, head: string): Offer => ({
  id: name,
  name,
  amount: 20,
  currency: 'divine',
  cost: 20,
  link: 'https://www.pathofexile.com/trade2/search/poe2/Pretend/invented',
  text: `Rarity: ${head}\n--------\nItem Level: 40`,
  before: { damage: 41200 },
  after: { damage: 43900 },
  at: 0
})
const toBuy = (
  place: ShoppingPiece['place'],
  what: string,
  change: Partial<ShoppingPiece>
): ShoppingPiece => ({
  place,
  what,
  needs: [],
  why: 'Mais dano para a sua build.',
  old: 'guarde para outro personagem.',
  levels: null,
  most: 20,
  inSet: false,
  spares: 3,
  status: 'planned',
  offer: null,
  paid: 0,
  isWorn: false,
  wasOn: null,
  mayWear: null,
  ...change
})
const LIST: ShoppingList = {
  version: 1,
  currency: 'divine',
  budget: 120,
  every: 15,
  block: 30,
  goal: 75,
  penalty: null,
  pieces: [
    toBuy('Weapon 1', 'Arco com mais dano', {
      status: 'waiting',
      offer: offer('Heavy Crude Bow of the Fox', 'Magic\nHeavy Crude Bow of the Fox')
    }),
    toBuy('Helmet', 'Elmo com vida', {
      status: 'bought',
      offer: offer('Invented Veil', 'Rare\nInvented Veil\nIron Crown'),
      paid: 18
    }),
    toBuy('Boots', 'Botas com velocidade', {})
  ],
  balance: null,
  news: null,
  at: 0
}
const SWAP = {
  kind: 'item',
  slot: 'weapon',
  out: [
    { name: 'Heavy Crude Bow of the Fox', base: 'Heavy Crude Bow of the Fox', rarity: 'MAGIC' }
  ],
  in: [{ name: 'Shortbow', base: 'Shortbow', rarity: 'RARE', lines: ['+35 to maximum Life'] }]
} as unknown as SwapCard

type Shown = {
  readonly story: Story
  readonly pieces?: OwnPieces
  readonly comes?: boolean
  readonly stage?: string
  readonly isSecond?: boolean
  readonly isSwap?: boolean
}

function shown(options: Shown): ReturnType<typeof defineFixture> {
  const { story, pieces = NO_PIECES, comes = true, stage, isSecond, isSwap } = options
  const show = (): void => {
    showPlanner(story, pieces)
    pretendAlso({
      poe2Build: { getCurrent: async () => WRITTEN },
      poe2Pictures: {
        isOn: async () => true,
        get: async (key) => (comes ? madeUp(key, true) : null)
      }
    })
    const told = summariseBuild(WRITTEN)
    usePoe2Preferences.setState({ build: told.key })
    useBuild.setState({ build: WRITTEN, told, selection: savedSelection(WRITTEN), loaded: true })
    if (stage) {
      chooseSets({
        itemSetId: stage,
        skillSetId: stage,
        treeIndex: Number(stage),
        weaponSet: 1
      })
    }
  }
  return defineFixture({
    setup: () => {
      show()
      picturesAre(true)
    },
    interact: async () => {
      await pause()
      show()
      await pause()
    },
    render: () => (
      <Full>
        {isSwap ? (
          <div className="poe2" style={{ display: 'block', height: '100%' }}>
            <div className="poe2-native" style={{ display: 'block', height: 'auto', padding: 40 }}>
              <div style={{ maxWidth: 520 }}>
                <SwapSides card={SWAP} />
              </div>
            </div>
          </div>
        ) : isSecond ? (
          <Fed view="second" chat={QUIET} card={null} />
        ) : (
          <Poe2Shell />
        )}
      </Full>
    )
  })
}

const build: Story = { tab: 'build' }
const playing: Story = { tab: 'playing' }
export const ownBuild = shown({ story: build, pieces: PIECES })
export const ownPlaying = shown({ story: playing, pieces: PIECES })
export const ownSecond = shown({ story: playing, pieces: PIECES, isSecond: true })
export const ownOffline = shown({ story: build, pieces: PIECES, comes: false })
export const writtenFirst = shown({ story: build, stage: '1' })
export const writtenMiddle = shown({ story: build, stage: '2' })
export const writtenLast = shown({ story: { ...build, language: 'en' }, stage: '3' })
export const writtenPlaying = shown({ story: playing })
export const ownShopping = shown({ story: { tab: 'shop', shopping: LIST } })
export const ownSwap = shown({ story: build, isSwap: true })
