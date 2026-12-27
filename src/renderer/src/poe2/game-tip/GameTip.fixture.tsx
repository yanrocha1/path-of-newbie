import type { Poe2Build, Poe2BuildItem, Poe2Gem } from '../../../../shared/poe2/build'
import { summariseBuild } from '../../../../shared/poe2/build/build-summary'
import { savedSelection } from '../../../../shared/poe2/build/build-view'
import type { Poe2CompactTree } from '../../../../shared/poe2/tree'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { pretendStats } from '../playing/pretend-build.fixture-data'
import { pretendMain } from '../playing/pretend-main.fixture-data'
import { stageKey, useCalculated } from '../build/calculated'
import { useBuild } from '../build/current-build'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { BuildScreen } from '../screens/BuildScreen'
import { BuildTreeScreen } from '../screens/BuildTreeScreen'
import { SettingsWindow } from '../settings/SettingsWindow'
import { closeSettings, openSettings } from '../settings/settings-place'
import { SetupWizard } from '../setup/SetupWizard'
import { DialogProvider } from '../shell/dialog'
import { GameTipLayer } from './GameTipLayer'
import '../styles/poe2-theme.css'
import '../styles/poe2-base.css'
import '../styles/poe2-edges.css'
import '../styles/poe2-controls.css'
import '../styles/poe2-shell.css'
import '../styles/poe2-character.css'
import '../styles/poe2-screens.css'

/** The person and everything they wear are invented. */
function item(
  id: string,
  base: string,
  more: Partial<Poe2BuildItem>,
  explicitLines: readonly string[]
): Poe2BuildItem {
  const own = { enchantLines: [], runeLines: [], implicitLines: [], ...more }
  return {
    id,
    name: base,
    base,
    rarity: 'RARE',
    itemLevel: 68,
    levelReq: null,
    quality: null,
    corrupted: false,
    header: {},
    ...own,
    explicitLines,
    lines: [...own.enchantLines, ...own.runeLines, ...own.implicitLines, ...explicitLines]
  }
}

const gem = (name: string, level: number, quality: number, isSupport = false): Poe2Gem => ({
  name,
  level,
  quality,
  enabled: true,
  isSupport,
  count: 1,
  gemId: '',
  skillId: '',
  variantId: ''
})
const group = (index: number, active: Poe2Gem, supports: readonly string[]) => {
  const supportGems = supports.map((name) => gem(name, 1, 0, true))
  return {
    index,
    label: '',
    slot: null,
    enabled: true,
    includeInFullDps: false,
    mainActiveSkill: 1,
    gems: [active, ...supportGems],
    activeGems: [active],
    supportGems
  }
}

const SLOTS: Record<string, Poe2BuildItem> = {
  'Weapon 1': item(
    '1',
    'Composite Bow',
    {
      name: 'Pretend Arch',
      quality: 20,
      header: { sockets: 2 },
      runeLines: ['Adds 7 to 11 Fire Damage']
    },
    [
      'Adds 9 to 17 Physical Damage',
      '62% increased Physical Damage',
      '14% increased Attack Speed',
      '+1.5% to Critical Hit Chance',
      '+21 to Dexterity'
    ]
  ),
  Helmet: item(
    '2',
    'Magus Tiara',
    { name: 'Paper Crown', corrupted: true, header: { energyShield: 148, sockets: 1 } },
    ['+62 to maximum Energy Shield', '+22% to Lightning Resistance', '+35 to maximum Mana']
  ),
  'Body Armour': item(
    '3',
    'Vile Robe',
    {
      name: 'Made-up Shroud',
      quality: 12,
      header: { energyShield: 402, sockets: 2, mirrored: true },
      enchantLines: ['15% increased Spirit']
    },
    ['110% increased Energy Shield', '+88 to maximum Life', '+31% to Fire Resistance']
  ),
  Gloves: item('4', 'Adorned Gloves', { rarity: 'NORMAL', header: { energyShield: 43 } }, []),
  Boots: item(
    '5',
    'Elaborate Sandals',
    {
      name: 'Pretend Elaborate Sandals of the Test',
      rarity: 'MAGIC',
      header: { energyShield: 64 }
    },
    ['25% increased Movement Speed']
  ),
  Belt: item('6', 'Fine Belt', { name: 'Loose Knot' }, [
    '+86 to maximum Life',
    'Has 2 Charm Slots'
  ]),
  Amulet: item('7', 'Solar Amulet', { name: 'Tin Sun', implicitLines: ['+13 to Spirit'] }, [
    '+15 to Intelligence',
    '+36 to maximum Mana',
    '+18% to Chaos Resistance'
  ]),
  'Ring 1': item(
    '8',
    'Sapphire Ring',
    { name: 'Old Loop', implicitLines: ['+25% to Cold Resistance'] },
    ['+45 to maximum Mana', '+24 to maximum Life']
  ),
  'Flask 1': item('9', 'Ultimate Life Flask', { rarity: 'MAGIC', quality: 10 }, [
    '35% increased Amount Recovered',
    '18% reduced Charges per use'
  ]),
  'Charm 1': item('10', 'Thawing Charm', { rarity: 'MAGIC' }, ['25% increased Duration'])
}

const BUILD: Poe2Build = {
  schemaVersion: 1,
  source: { kind: 'file', importedAt: '2026-01-01T00:00:00Z', fileName: 'Pretend.xml' },
  character: {
    className: 'Witch',
    ascendancy: 'Lich',
    level: 63,
    mainSocketGroup: 1,
    targetVersion: '0_1'
  },
  sets: {
    items: [
      {
        id: '1',
        title: '',
        weaponSet: 1,
        slots: SLOTS,
        jewelSockets: {
          '61419': item('20', 'Ruby', { name: 'Glass Bead', itemLevel: 70 }, [
            '12% increased Spell Damage',
            '8% increased maximum Life'
          ])
        },
        runes: { 'Weapon 1 Rune #1': 'Lesser Desert Rune' }
      }
    ],
    activeItemSetId: '1',
    skills: [
      {
        id: '1',
        title: '',
        groups: [
          group(1, gem('Ice Nova', 16, 18), ['Controlled Destruction', 'Magnified Area II']),
          group(2, gem('Contagion', 14, 0), ['Prolonged Duration II']),
          group(3, gem('Fireball', 19, 12), [])
        ]
      }
    ],
    activeSkillSetId: '1',
    trees: [
      {
        index: 1,
        title: '',
        treeVersion: '0_4',
        classId: 1,
        ascendClassId: 0,
        nodes: [54447, 44871, 56216, 9485, 60685, 1826, 39037, 517, 61027, 61419],
        weaponSet1Nodes: [],
        weaponSet2Nodes: [],
        attributeOverrides: { str: [60685], dex: [1826], int: [56216] },
        sockets: { '61419': '20' }
      }
    ],
    activeTreeIndex: 1,
    configs: [],
    activeConfigSetId: '1'
  },
  savedFileStats: { kind: 'saved-in-file', calculatedNow: false, stats: { Life: 1275 } },
  notes: { trust: 'untrusted-third-party', text: '' }
}

const STATS = pretendStats({ spec: 1, itemSet: 0, skillSet: 0 })

type Page = 'build' | 'tree' | 'settings' | 'setup'
const PAGES: Record<Page, () => React.JSX.Element> = {
  build: () => <BuildScreen onSetup={() => {}} />,
  tree: () => <BuildTreeScreen />,
  settings: () => <SettingsWindow />,
  setup: () => <SetupWizard only={null} onDone={() => {}} />
}

/** Fills the window, so each size of it is a real one. */
function page(name: Page, language: 'pt' | 'en', character: 'build' | 'example' = 'build') {
  const Screen = PAGES[name]
  return defineFixture({
    setup: () => {
      if (name === 'settings') {
        openSettings('general')
      } else {
        closeSettings()
      }
      const told = summariseBuild(BUILD)
      const selection = savedSelection(BUILD)
      usePoe2Preferences.setState({ language, setupDone: true, readyToPlaySeen: true, character })
      useBuild.setState({ build: BUILD, told, selection, loaded: true })
      useCalculated.setState({
        of: stageKey(told.key, selection),
        stats: STATS,
        working: false
      })
      pretendMain({
        poe2Engine: {
          getTreeData: async () =>
            (await import('../../../../../resources/poe2-trees/0_4.json'))
              .default as unknown as Poe2CompactTree
        }
      })
    },
    render: () => (
      <div className="poe2" style={{ position: 'fixed', inset: 0 }}>
        <DialogProvider>
          {name === 'setup' ? (
            <div className="setup-layer">
              <Screen />
            </div>
          ) : (
            <div className="shell">
              <div className="left-side" style={{ background: 'var(--poe2-chat-background)' }} />
              <main>
                <div className="content">
                  <Screen />
                </div>
              </main>
            </div>
          )}
          <GameTipLayer />
        </DialogProvider>
      </div>
    )
  })
}

export const build = page('build', 'pt')
export const buildEnglish = page('build', 'en')
export const example = page('build', 'pt', 'example')
export const tree = page('tree', 'pt')
export const treeEnglish = page('tree', 'en')
export const settings = page('settings', 'pt')
export const setup = page('setup', 'pt')
