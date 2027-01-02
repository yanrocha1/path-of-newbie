// The window over the game as main would put it, over an invented place. Invented items and prices; the
// outlines are ours and only mark what the game keeps for itself.
import { useEffect, useState } from 'react'
import { atlasInTwo, readAtlasPackage, type AtlasPackage } from '../../../../shared/poe2/atlas'
import { recommendedPlan } from '../../../../shared/poe2/atlas-tools/ready-routes'
import type { CopiedItemCard, LastValue } from '../../../../shared/poe2/copied-item'
import type { LevelingPlan, LevelingStep } from '../../../../shared/poe2/leveling'
import { CURRENT_TRADE_LEAGUE, type CopiedWorth } from '../../../../shared/poe2/trade'
import { readGlanceSnapshot, type GlanceSnapshot } from '../../../../shared/poe2/windows/glance'
import type { PanelView } from '../../../../shared/poe2/windows/panel'
import { panelIn, PANEL_WIDTH, type Rect } from '../../../../shared/poe2/windows/panel-place'
import type { PanelTab } from '../../../../shared/poe2/windows/panel-now'
import type { PanelReport } from '../../../../shared/poe2/windows/panel-report'
import { useAtlasData } from '../atlas/atlas-data'
import { changeKept } from '../atlas/atlas-store'
import { useCampaign } from '../atlas/campaign'
import { useLeveling } from '../leveling/leveling-store'
import { pretendLeveling } from '../leveling/pretend-leveling.fixture-data'
import { CARD, prepare, type Story } from '../playing/pretend-app.fixture-data'
import { QUIET } from '../playing/pretend-window.fixture-data'
import { usePlaying } from '../playing/use-playing'
import type { Poe2Language } from '../preferences/preferences-store'
import { PanelWindow } from './PanelWindow'
import { usePanelReport } from './use-panel-report'
import '../styles/every-look.css'
import './panel-window.css'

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
  name: string,
  base: string,
  kind: NonNullable<LastValue['card']['head']['kind']>,
  worth: Range,
  ago: number
): LastValue => ({
  card: {
    ...CARD,
    id: name,
    head: { name, base, kind, rarity: 'rare', unusable: false },
    price: undefined,
    worth
  } as LastValue['card'],
  at: Date.now() - ago * MINUTE,
  league: CURRENT_TRADE_LEAGUE
})
const inChaos = { currency: 'chaos', also: [] } as const
export const ITEMS: PanelView = {
  copies: true,
  last: item('Doom Loop', 'Sapphire Ring', 'ring', range(2, 3), 1),
  unsought: null,
  isAdjusted: false,
  isDearestFirst: true,
  rates: { divine: 240, chaos: 12, at: new Date().setHours(0, 10, 0, 0) },
  before: [
    item('Amber Charm', 'Gold Amulet', 'amulet', range(5, 7), 6),
    item('Storm Grip', 'Stitched Gloves', 'gloves', range(1, 2), 14),
    item(
      'Rawhide Knot of the Long Winter',
      'Rawhide Belt',
      'belt',
      range(14, 18, { ...inChaos, trust: 'high', why: 'many-near' }),
      21
    ),
    item(
      'Dusk Step',
      'Rough Boots',
      'boots',
      range(3, 3, { ...inChaos, trust: 'low', why: 'set-apart', atLeast: true }),
      40
    )
  ]
}

const nextTick = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms))

/** The plan at that step, with all before it done. */
function at(plan: LevelingPlan, isNext: (step: LevelingStep) => boolean): LevelingPlan {
  const own = plan.acts.find(({ id }) => id === plan.now)!
  const place = own.steps.findIndex(isNext)
  const next = own.steps[place]!
  return {
    ...plan,
    level: next.level,
    next: next.id,
    acts: plan.acts.map((act) =>
      act !== own
        ? act
        : {
            ...act,
            steps: act.steps.map((step, index) => ({
              ...step,
              state: index < place ? 'done' : index === place ? 'now' : 'later'
            }))
          }
    )
  }
}

async function readAtlas(): Promise<{ en: AtlasPackage; pt: AtlasPackage }> {
  const [en, pt] = await Promise.all([
    import('../../../../../resources/poe2-atlas/en.json?raw'),
    import('../../../../../resources/poe2-atlas/pt-BR.json?raw')
  ])
  const [one, other] = [en, pt].map((text) => readAtlasPackage(text.default))
  if (!one?.ok || !other?.ok) {
    throw new Error('The Atlas file of the app does not open')
  }
  return { en: one.atlas, pt: other.atlas }
}

async function endCampaign(language: Poe2Language): Promise<void> {
  const both = await readAtlas()
  useAtlasData.setState({
    atlas: atlasInTwo(both[language], both[language]),
    both,
    pointsRead: true
  })
  useCampaign.setState({ answer: 'done' })
  const plan = recommendedPlan(both.en, language)
  const placed = (plan?.parts.flatMap(({ steps }) => steps) ?? [])
    .slice(0, 9)
    .map(({ point }) => point)
  changeKept((atlas) => ({
    ...atlas,
    trees: { ...atlas.trees, main: { plan, placed, options: {}, passed: [], past: [] } }
  }))
}

export type Moment = {
  readonly language?: Poe2Language
  readonly tab?: PanelTab
  /** The step of the campaign they are at; without it the campaign is over. */
  readonly at?: LevelingStep['kind']
  /** They have a point to spend. */
  readonly spends?: boolean
  readonly story?: Story
  readonly items?: PanelView
  readonly copied?: CopiedItemCard
  readonly report?: (told: PanelReport) => PanelReport
  readonly snapshot?: (told: GlanceSnapshot) => GlanceSnapshot
  /** Where the person left it, from the corner of the game. */
  readonly kept?: Rect
  readonly opacity?: number
}

export async function showMoment(moment: Moment): Promise<void> {
  const { language = 'pt' } = moment
  prepare({ language, card: null, gameLevel: moment.at ? 24 : 82, ...moment.story })
  const plan = await pretendLeveling({ act: 2, automatic: true }).get()
  await nextTick(300)
  if (moment.at) {
    useLeveling.setState({ plan: plan && at(plan, ({ kind }) => kind === moment.at) })
  } else {
    useLeveling.setState({ plan: null })
    await endCampaign(language)
  }
}

const NAMES: Record<PanelTab, readonly string[]> = {
  now: ['Agora', 'Now'],
  tree: ['Árvore', 'Tree'],
  campaign: ['Campanha', 'Campaign'],
  atlas: ['Atlas'],
  items: ['Itens', 'Items']
}
export async function openTab(tab: PanelTab = 'now'): Promise<void> {
  await nextTick(700)
  ;[...document.querySelectorAll<HTMLElement>('.pn-top button')]
    .find(({ textContent }) => NAMES[tab].includes(textContent ?? ''))
    ?.click()
  await nextTick(1500)
}

/** Ours: what stands for the game behind it. */
function Ground(): React.JSX.Element {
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
  // Spans: the distances are measured between blocks of the app, and these are of the game.
  return (
    <>
      <span style={{ ...orb, left: 12 * unit }} />
      <span style={{ ...orb, right: 12 * unit }} />
      <span
        style={{
          ...outline,
          right: 24 * unit,
          top: 24 * unit,
          width: 336 * unit,
          height: 288 * unit
        }}
      />
    </>
  )
}

export function Scene(props: Moment): React.JSX.Element | null {
  const { language = 'pt', items = ITEMS, report: changed, snapshot: told } = props
  const { view } = usePlaying()
  const report = usePanelReport(view)
  const [isReady, setReady] = useState(false)
  useEffect(() => {
    globalThis.poe2Glance = {
      look: async () => null as never,
      ask: async () => {},
      pictures: window.api.poe2Pictures,
      onLooked: () => () => {},
      tree: (version) => window.api.poe2Engine.getTreeData(version),
      act: async () => {}
    }
    setReady(true)
  }, [])
  if (!view || !isReady) {
    return null
  }
  const game = { x: 0, y: 0, width: innerWidth, height: innerHeight }
  const place = panelIn(game, props.kept ?? null)
  const own = { ...report, hasPoint: props.spends ?? false }
  const snapshot = readGlanceSnapshot({
    language,
    agent: { name: 'Path of Newbie', face: 'newbie' },
    playing: view,
    chat: QUIET,
    nextStep: null,
    build: null,
    panel: changed ? changed(own) : own
  })
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        background:
          'radial-gradient(circle at 24% 34%, #4a2c16 0 4%, transparent 26%), repeating-linear-gradient(118deg, #0d0c0d 0 46px, #151318 46px 92px, #09090b 92px 130px)'
      }}
    >
      <Ground />
      <div
        style={{
          position: 'absolute',
          left: place.x,
          top: place.y,
          width: place.width,
          height: place.height
        }}
      >
        <PanelWindow
          snapshot={told ? told(snapshot) : snapshot}
          language={language}
          opacity={props.opacity ?? 100}
          shortcut="F8"
          question={{ id: '', text: '', state: null, elsewhere: null }}
          copied={props.copied ?? null}
          lastCopied={null}
          secondChat={false}
          panel={items}
          zoom={place.width / PANEL_WIDTH}
        />
      </div>
    </div>
  )
}
