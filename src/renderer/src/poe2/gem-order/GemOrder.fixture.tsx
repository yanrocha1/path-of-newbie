// The Build tab with four invented builds, and the hint of some gems. Nothing here is of a real person.
import type { Poe2Build, Poe2Gem, Poe2SkillGroup } from '../../../../shared/poe2/build'
import { summariseBuild } from '../../../../shared/poe2/build/build-summary'
import { savedSelection } from '../../../../shared/poe2/build/build-view'
import type { Poe2PlannedGem } from '../../../../shared/poe2/build/planner-plan'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { forgetCalculated } from '../build/calculated'
import { useBuild } from '../build/current-build'
import { GameTipLayer } from '../game-tip/GameTipLayer'
import { useLive } from '../playing/live-character'
import { pretendMain } from '../playing/pretend-main.fixture-data'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { BuildScreen } from '../screens/BuildScreen'
import { DialogProvider } from '../shell/dialog'
import '../styles/poe2-theme.css'
import '../styles/poe2-base.css'
import '../styles/poe2-edges.css'
import '../styles/poe2-controls.css'
import '../styles/poe2-shell.css'
import '../shell/shell.css'
import '../styles/poe2-character.css'
import '../styles/poe2-screens.css'

type Skill = {
  name: string
  level?: number
  supports?: readonly string[]
  /** What the author called the group. */
  label?: string
  off?: boolean
}
type Made = {
  className: string
  ascendancy: string
  level: number
  /** Its place in the list, from 1. */
  main: number
  skills: readonly Skill[]
  planned?: readonly Poe2PlannedGem[]
}

const gem = (name: string, level: number, isSupport: boolean): Poe2Gem => ({
  name,
  level,
  quality: 0,
  enabled: true,
  isSupport,
  count: 1,
  gemId: '',
  skillId: '',
  variantId: ''
})

function group({ name, level = 1, supports = [], label = '', off }: Skill, at: number) {
  const activeGems = [gem(name, level, false)]
  const supportGems = supports.map((support) => gem(support, 1, true))
  return {
    index: at + 1,
    label,
    slot: null,
    enabled: !off,
    includeInFullDps: false,
    mainActiveSkill: 1,
    gems: [...activeGems, ...supportGems],
    activeGems,
    supportGems
  } satisfies Poe2SkillGroup
}

function made({ className, ascendancy, level, main, skills, planned }: Made): Poe2Build {
  const importedAt = `2026-01-01T00:00:${String(skills.length).padStart(2, '0')}Z`
  const fileName = 'Pretend.xml'
  return {
    schemaVersion: 1,
    source: planned
      ? {
          kind: 'planner',
          importedAt,
          fileName: 'Pretend.build',
          plan: {
            points: [],
            starts: [],
            gems: planned,
            notes: [],
            unknown: { points: 0, gems: 0, items: 0 },
            leftOut: { points: 0, gems: 0, items: 0 },
            apart: 0,
            attributesUnsaid: 0,
            classKnown: true,
            ascendancy: 'unsaid'
          }
        }
      : { kind: 'file', importedAt, fileName },
    character: { className, ascendancy, level, mainSocketGroup: main, targetVersion: '0_1' },
    sets: {
      items: [{ id: '1', title: '', weaponSet: 1, slots: {}, jewelSockets: {}, runes: {} }],
      activeItemSetId: '1',
      skills: [{ id: '1', title: '', groups: skills.map(group) }],
      activeSkillSetId: '1',
      trees: [
        {
          index: 1,
          title: '',
          treeVersion: '1_0',
          classId: 1,
          ascendClassId: 0,
          nodes: [],
          weaponSet1Nodes: [],
          weaponSet2Nodes: [],
          attributeOverrides: { str: [], dex: [], int: [] },
          sockets: {}
        }
      ],
      activeTreeIndex: 1,
      configs: [],
      activeConfigSetId: '1'
    },
    savedFileStats: { kind: 'saved-in-file', calculatedNow: false, stats: {} },
    notes: { trust: 'untrusted-third-party', text: '' }
  }
}

const ATTACK = made({
  className: 'Ranger',
  ascendancy: 'Deadeye',
  level: 78,
  main: 3,
  skills: [
    { name: 'Blink', level: 14 },
    { name: "Sniper's Mark", level: 15, supports: ['Prolonged Duration II'] },
    {
      name: 'Lightning Arrow',
      level: 18,
      supports: ['Clarity I', 'Multishot II', 'Rapid Attacks II', 'Deliberation', 'Chain I']
    },
    { name: 'Herald of Thunder', level: 16, supports: ['Magnified Area I'] },
    {
      name: 'Lightning Rod',
      level: 18,
      label: 'Single target / boss',
      supports: ['Rapid Attacks I', 'Concentrated Area', 'Shock Conduction I']
    }
  ]
})

const MINIONS = made({
  className: 'Witch',
  ascendancy: 'Infernalist',
  level: 72,
  main: 2,
  skills: [
    { name: 'Pain Offering', level: 14, supports: ['Prolonged Duration I'] },
    {
      name: 'Skeletal Arsonist',
      level: 17,
      supports: ['Feeding Frenzy I', 'Minion Pact I', 'Magnified Area II', 'Fire Mastery']
    },
    { name: 'Summon Infernal Hound', level: 1, supports: ['Meat Shield I'] },
    { name: 'Raging Spirits', level: 16, supports: ['Minion Splash I'] },
    { name: 'Skeletal Sniper', level: 16, supports: ['Rapid Attacks I', 'Feeding Frenzy I'] }
  ]
})

const always = (name: string, from: number, skill?: string): Poe2PlannedGem => ({
  name,
  from,
  to: 100,
  ...(skill && { skill })
})
const CAMPAIGN = made({
  className: 'Warrior',
  ascendancy: 'None',
  level: 14,
  main: 1,
  skills: [
    { name: 'Boneshatter', supports: ['Impact Shockwave', 'Brutality II', 'Heft'] },
    { name: 'Leap Slam', supports: [] },
    { name: 'Infernal Cry', supports: ['Prolonged Duration I'] }
  ],
  planned: [
    always('Boneshatter', 1),
    always('Impact Shockwave', 6, 'Boneshatter'),
    always('Brutality II', 12, 'Boneshatter'),
    always('Heft', 31, 'Boneshatter'),
    always('Leap Slam', 22),
    always('Infernal Cry', 6),
    always('Prolonged Duration I', 24, 'Infernal Cry')
  ]
})

const TEN = made({
  className: 'Ranger',
  ascendancy: 'Deadeye',
  level: 92,
  main: 1,
  skills: [
    {
      name: 'Lightning Arrow',
      level: 20,
      supports: ['Multishot II', 'Rapid Attacks II', 'Deliberation', 'Chain I', 'Rage II']
    },
    { name: 'Mirage Deadeye', supports: ['Rapid Attacks I'] },
    {
      name: 'Lightning Rod',
      level: 19,
      label: 'Boss',
      supports: ['Concentrated Area', 'Rapid Attacks I', 'Shock Conduction I']
    },
    { name: 'Blink', level: 16, supports: ['Prolonged Duration I'] },
    { name: "Sniper's Mark", level: 17, supports: ['Prolonged Duration II'] },
    { name: 'Herald of Thunder', level: 18, supports: ['Magnified Area I'] },
    { name: 'Wind Dancer', level: 17, supports: ['Clarity I'] },
    { name: 'Called Shots' },
    { name: 'Barrage', level: 18, supports: ['Prolonged Duration I'] },
    { name: 'Cast on Critical', level: 15, supports: ['Magnified Area II'] },
    {
      name: 'Tornado Shot',
      level: 18,
      supports: ['Rapid Attacks I', 'Magnified Area II'],
      off: true
    }
  ]
})

type Shown = {
  language?: 'pt' | 'en'
  /** The level the person said. */
  level?: number
  character?: 'build' | 'example'
  interact?: (frame: HTMLElement) => void | Promise<void>
}

const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms))

async function gemsOf(frame: HTMLElement): Promise<HTMLElement> {
  for (let tries = 0; tries < 60; tries += 1) {
    const gems = frame.ownerDocument.querySelector<HTMLElement>('.gems')
    if (gems) {
      return gems
    }
    await wait(50)
  }
  throw new Error('The gems are not on the page.')
}

async function toGems(frame: HTMLElement): Promise<void> {
  const gems = await gemsOf(frame)
  await wait(300)
  gems.scrollIntoView({ block: 'start' })
}

function page(build: Poe2Build, shown: Shown = {}): ReturnType<typeof defineFixture> {
  const { language = 'pt', level, character = 'build', interact = toGems } = shown
  return defineFixture({
    setup: () => {
      localStorage.removeItem('poe2.gem-marks.v1')
      pretendMain({})
      const told = summariseBuild(build)
      forgetCalculated()
      usePoe2Preferences.setState({
        language,
        gameLanguage: language,
        setupDone: true,
        readyToPlaySeen: true,
        character
      })
      useLive.setState({
        game: null,
        byHand:
          level === undefined ? {} : { [build.source.importedAt]: { level, taken: null } as never }
      })
      useBuild.setState({ build, told, selection: savedSelection(build), loaded: true })
    },
    interact,
    render: () => (
      <div className="poe2" style={{ position: 'fixed', inset: 0 }}>
        <DialogProvider>
          <div className="shell">
            <div className="left-side" style={{ background: 'var(--poe2-chat-background)' }} />
            <main>
              <div className="content">
                <BuildScreen onSetup={() => {}} />
              </div>
            </main>
          </div>
          <GameTipLayer />
        </DialogProvider>
      </div>
    )
  })
}

/** The first two of the main skill, and then the next one from the top. */
async function markThree(frame: HTMLElement): Promise<void> {
  await toGems(frame)
  const gems = await gemsOf(frame)
  const boxes = [...gems.querySelectorAll<HTMLElement>('.gem-mark')]
  boxes[0]?.click()
  boxes[1]?.click()
  await wait(100)
  gems.querySelector<HTMLElement>('.gems-next .action')?.click()
}

/** Opens the hint of a gem and holds it. */
const hintOf =
  (english: string, inGame = english) =>
  async (frame: HTMLElement): Promise<void> => {
    await toGems(frame)
    const gems = await gemsOf(frame)
    const piece = [...gems.querySelectorAll<HTMLElement>('.gem [role="button"]')].find((one) =>
      [english, inGame].some((name) => one.textContent?.replaceAll('\u00a0', ' ').includes(name))
    )
    piece?.scrollIntoView({ block: 'center' })
    await wait(200)
    piece?.click()
  }

const HINTS = made({
  className: 'Ranger',
  ascendancy: 'Deadeye',
  level: 90,
  main: 1,
  skills: [
    { name: 'Blade Vortex', level: 11, supports: ['Rapid Attacks II', 'Alignment III'] },
    { name: 'Mirage Deadeye', supports: ['Rapid Attacks I'] }
  ]
})

export const attack = page(ATTACK)
export const minions = page(MINIONS)
export const campaign = page(CAMPAIGN, { level: 14 })
export const ten = page(TEN)
export const example = page(ATTACK, { character: 'example' })
export const attackEnglish = page(ATTACK, { language: 'en' })
export const marked = page(ATTACK, { interact: markThree })

const hint = (english: string, inGame?: string): ReturnType<typeof defineFixture> =>
  page(HINTS, { interact: hintOf(english, inGame) })
const hintEnglish = (english: string): ReturnType<typeof defineFixture> =>
  page(HINTS, { language: 'en', interact: hintOf(english) })

export const hintSkill = hint('Blade Vortex', 'Vórtice')
export const hintSkillEnglish = hintEnglish('Blade Vortex')
export const hintSupport = hint('Rapid Attacks II', 'Ataques Rápidos II')
export const hintSupportEnglish = hintEnglish('Rapid Attacks II')
export const hintAscendancy = hint('Mirage Deadeye', 'Miragem')
export const hintAscendancyEnglish = hintEnglish('Mirage Deadeye')
export const hintFamily = hint('Alignment III', 'Alinhamento')
export const hintFamilyEnglish = hintEnglish('Alignment III')
