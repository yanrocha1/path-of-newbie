// @vitest-environment happy-dom
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Poe2Build, Poe2KeptBuild } from '../../../../shared/poe2/build'
import { savedSelection } from '../../../../shared/poe2/build/build-view'
import { headOfItem, type CopiedHead } from '../../../../shared/poe2/copied-item'
import { POE2_LEVELING_CHANNELS, type LevelingStep } from '../../../../shared/poe2/leveling'
import { POE2_LIVE_CHANNELS, type LiveState, type OwnPieces } from '../../../../shared/poe2/live'
import { answerCampaign, loadCampaign, useCampaign, watchCampaign } from '../atlas/campaign'
import { useBuild } from '../build/current-build'
import { useKeptBuilds } from '../build/kept-builds'
import { useLive as useLog } from '../live/live-store'
import { keepPlayingTold } from '../live/tell-playing'
import { usePath } from '../playing/path-of-build'
import { usePlaying } from '../playing/use-playing'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useLeveling, watchLeveling } from './leveling-store'

/** Only what this needs of main, whose own types are of another project. */
type Store = {
  importText: (text: string, name: string) => Promise<Poe2Build>
  use: (id: string) => Promise<Poe2Build>
  getCurrent: () => Promise<Poe2Build | null>
  listKept: () => Promise<readonly Poe2KeptBuild[]>
}
type Desk = {
  state: () => LiveState
  look: () => Promise<void>
  setOn: (on: boolean) => Promise<void>
}
type Live = {
  desk: Desk
  copied: { wear: (text: string, head: CopiedHead, compared: null) => Promise<unknown> }
}
type Log = {
  entered: () => Log
  take: (...ids: string[]) => Log
  area: (code: string, level: number) => Log
  level: (name: string, className: string, level: number) => Log
  text: () => string
}
type PlannerNode = { id: number; links: readonly number[]; ascendancy: string | null }
type PlannerData = () => Promise<{
  nodes: ReadonlyMap<string, PlannerNode>
  starts: ReadonlyMap<number, readonly string[]>
  ascendancies: ReadonlyMap<string, { ascendancy: string | null }>
}>

const { Poe2BuildStore } = await vi.importActual<{
  Poe2BuildStore: new (options: { userDataDir: string; plannerData: PlannerData }) => Store
}>('../../../../main/poe2/build/build-store')
const { plannerGameDataReader } = await vi.importActual<{
  plannerGameDataReader: (pobRoot: string) => PlannerData
}>('../../../../main/poe2/build/planner-game-data')
const { getPobEngineResourcePaths } = await vi.importActual<{
  getPobEngineResourcePaths: () => { pobRoot: string }
}>('../../../../main/poe2/engine/pob-engine-paths')
const { registerPoe2Leveling } = await vi.importActual<{
  registerPoe2Leveling: (store: Store, live: Live) => unknown
}>('../../../../main/poe2/leveling/leveling-ipc')
const { pretendGuide } = await vi.importActual<{
  pretendGuide: (stages: readonly object[]) => { xml: string }
}>('../../../../main/poe2/leveling/leveling-pretend.test-support')
const { registerPoe2Live } = await vi.importActual<{
  registerPoe2Live: (store: Store, engine: unknown) => Live
}>('../../../../main/poe2/live/live-ipc')
const { NO_ENGINE, pretendLog } = await vi.importActual<{
  NO_ENGINE: unknown
  pretendLog: () => Log
}>('../../../../main/poe2/live/live-pretend.test-support')
const { TEST_GAME_FOLDER } = await vi.importActual<{ TEST_GAME_FOLDER: string }>(
  '../../../../main/poe2/live/log-places'
)

type Handler = (event: object, ...raw: unknown[]) => Promise<unknown>
const main = vi.hoisted(() => ({
  handlers: new Map<string, unknown>(),
  listeners: new Set<() => void>()
}))
vi.mock('electron', () => ({
  app: { getPath: () => '/nobody', isPackaged: false },
  BrowserWindow: { fromWebContents: () => null },
  dialog: {},
  ipcMain: { handle: (channel: string, handler: unknown) => main.handlers.set(channel, handler) }
}))
vi.mock('../../../../main/ipc/ui', () => ({
  isTrustedUIRenderer: () => true,
  isTrustedUIRendererMainFrame: () => true,
  sendToTrustedUIRenderer: (channel: string) =>
    channel === 'poe2-leveling:changed' && main.listeners.forEach((listener) => listener())
}))
vi.mock('../../../../main/windows/windows-native-registry', () => ({
  loadWindowsNativeRegistry: () => {
    throw new Error('a test looked for the real game')
  }
}))

const ask = <T>(channel: string, ...raw: unknown[]): Promise<T> =>
  (main.handlers.get(channel) as Handler)({ sender: {} }, ...raw) as Promise<T>

const BEGINS = [1, 5, 8, 16, 22, 26, 41, 65, 80]
const ENDS = [4, 7, 15, 21, 25, 40, 64, 79, 100]
/** Points only of the bow, given back at 41. */
const OF_THE_BOW = 8

const plannerData = plannerGameDataReader(getPobEngineResourcePaths().pobRoot)

/** An invented way in the game's own tree: each point beside one before it. */
async function wayOf(className: string) {
  const tree = JSON.parse(await readFile(path.resolve('resources/poe2-trees/1_0.json'), 'utf8'))
  const isSpent = (id: number): boolean => tree.nodes[id] && tree.nodes[id].kind !== 'mastery'
  const { nodes, starts, ascendancies } = await plannerData()
  const start = [...starts].find(([, names]) => names.includes(className))![0]
  const near = new Map<number, Set<number>>()
  const all = [...nodes].map(([logId, node]) => ({ logId, ...node }))
  const byId = new Map(all.map((node) => [node.id, node]))
  for (const { id, links } of all) {
    for (const other of links) {
      near.set(id, (near.get(id) ?? new Set()).add(other))
      near.set(other, (near.get(other) ?? new Set()).add(id))
    }
  }
  const cameFrom = new Map<number, number>()
  const order = new Set([start])
  for (const from of order) {
    for (const id of near.get(from) ?? []) {
      const node = byId.get(id)
      if (
        order.size < 100 &&
        node &&
        isSpent(id) &&
        !node.ascendancy &&
        !starts.has(id) &&
        !order.has(id)
      ) {
        order.add(id)
        cameFrom.set(id, from)
      }
    }
  }
  const parents = new Set(cameFrom.values())
  const way = [...order].filter((id) => id !== start)
  const bow = way.filter((id) => !parents.has(id)).slice(0, OF_THE_BOW)
  const idOf = (id: number): string => byId.get(id)!.logId
  return {
    ascendancy: [...ascendancies].find(([, one]) => one.ascendancy === 'Acolyte of Chayula')![0],
    trunk: way.filter((id) => !bow.includes(id)).map(idOf),
    bow: bow.map(idOf)
  }
}

function planOf({ ascendancy, trunk, bow }: Awaited<ReturnType<typeof wayOf>>): string {
  // At the end of each stage, one point for each level but the first.
  const heldAt = ENDS.map((end, at) => end - 1 - (at === 4 ? 4 : at === 5 ? OF_THE_BOW : 0))
  const during = (from: number, to: number, text: string) => ({
    level_interval: [from, to],
    additional_text: text
  })
  return JSON.stringify({
    name: 'Bow to daggers',
    ascendancy,
    passives: [
      ...trunk.map((id, at) => ({
        id,
        level_interval: [BEGINS[heldAt.findIndex((held) => at < held)] ?? 80, 100]
      })),
      ...bow.map((id, at) => ({ id, level_interval: [at < 4 ? 22 : 26, 40] }))
    ],
    skills: [
      {
        id: 'Metadata/Items/Gems/SkillGemLightningArrow',
        level_interval: [1, 40],
        support_skills: []
      },
      {
        id: 'Metadata/Items/Gems/SkillGemRainOfArrows',
        level_interval: [8, 40],
        support_skills: []
      },
      {
        id: 'Metadata/Items/Gems/SkillGemTempestFlurry',
        level_interval: [41, 100],
        support_skills: []
      }
    ],
    inventory_slots: [
      { inventory_id: 'Weapon1', ...during(1, 40, 'Rare bow with attack speed') },
      { inventory_id: 'Weapon1', ...during(41, 100, 'Rare dagger with critical hit chance') },
      { inventory_id: 'Offhand1', ...during(41, 100, 'Rare dagger with critical hit chance') },
      { inventory_id: 'Helm1', ...during(5, 64, 'Life and resistances') },
      { inventory_id: 'BodyArmour1', ...during(16, 100, 'Evasion and energy shield') },
      { inventory_id: 'Ring1', ...during(65, 100, 'Life and resistances') }
    ]
  })
}

const WAND =
  'Item Class: Wands\nRarity: Rare\nMy Song\nBone Wand\n--------\nRequires: Level 70\n--------\n+4 to Level of all Chaos Spell Skills'

let root: string
let store: Store
let desk: Desk
let copied: Live['copied']
let log: Log
let stops: (() => void)[]

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'poe2-new-build-'))
  await mkdir(path.join(root, 'person', TEST_GAME_FOLDER, 'logs'), { recursive: true })
  vi.stubEnv('POE2_TEST_PERSON_HOME', path.join(root, 'person'))
  localStorage.clear()
  log = pretendLog()
  store = new Poe2BuildStore({ userDataDir: root, plannerData })
  const live = registerPoe2Live(store, NO_ENGINE)
  ;({ desk, copied } = live)
  registerPoe2Leveling(store, live)
  const tree = JSON.parse(await readFile(path.resolve('resources/poe2-trees/1_0.json'), 'utf8'))
  Object.assign(window, {
    api: {
      poe2Engine: { getTreeData: async () => tree },
      poe2Live: {},
      poe2Leveling: {
        get: () => ask(POE2_LEVELING_CHANNELS.get),
        mark: (...raw: unknown[]) => ask(POE2_LEVELING_CHANNELS.mark, ...raw),
        readCampaign: () => ask(POE2_LEVELING_CHANNELS.readCampaign),
        sayCampaign: (...raw: unknown[]) => ask(POE2_LEVELING_CHANNELS.sayCampaign, ...raw),
        onChanged: (listener: () => void) => {
          main.listeners.add(listener)
          return () => main.listeners.delete(listener)
        }
      }
    }
  })
  usePoe2Preferences.setState({ character: 'build', language: 'pt', spoilers: false })
  stops = [keepPlayingTold(), watchLeveling(), watchCampaign()]
})
afterEach(async () => {
  cleanup()
  stops.forEach((stop) => stop())
  await desk.setOn(false)
  vi.unstubAllEnvs()
  await rm(root, { recursive: true, force: true })
})

/** What the game wrote is read, and every screen is told. */
async function follow(): Promise<void> {
  await writeFile(path.join(root, 'person', TEST_GAME_FOLDER, 'logs', 'Client.txt'), log.text())
  if (!desk.state().on) {
    await desk.setOn(true)
  }
  await desk.look()
  await screens()
}
async function screens(): Promise<void> {
  const [build, kept] = [await store.getCurrent(), await store.listKept()]
  await act(async () => {
    useBuild.setState({ build, selection: build && savedSelection(build), loaded: true })
    useKeptBuilds.setState({ kept })
    useLog.setState({ state: desk.state() })
  })
  await vi.waitFor(async () => {
    await loadCampaign()
    const said = await ask<{ answer: string | null }>(POE2_LEVELING_CHANNELS.readCampaign)
    expect(useCampaign.getState().answer).toBe(said.answer)
    expect(useLeveling.getState().plan).toEqual(await ask(POE2_LEVELING_CHANNELS.get))
  })
}
const plan = () => useLeveling.getState().plan!
const actOf = (id: number) => plan().acts.find((one) => one.id === id)!
const worn = async () =>
  (await ask<OwnPieces>(POE2_LIVE_CHANNELS.getPieces)).worn.map(({ slot }) => slot)
const kindsAt = (steps: readonly LevelingStep[], level: number) =>
  steps.filter((step) => step.level === level).map(({ kind }) => kind)

it('takes who ended the campaign to a new build from the first act, and back to the old one as it was', async () => {
  const old = pretendGuide([{ title: 'Level 90', nodes: [], gems: [['Contagion']] }]).xml
  await store.importText(old, 'Old.xml')
  const [first, second] = (await wayOf('Witch')).trunk
  log.entered().area('G_Endgame_Town', 65)
  log.level('Ana', 'Witch', 92).take(first!).level('Ana', 'Witch', 93).take(second!)
  await desk.setOn(false)
  await follow()
  answerCampaign('done')
  await copied.wear(WAND, headOfItem(WAND), null)
  await screens()
  const before = { plan: plan(), answer: useCampaign.getState().answer, worn: await worn() }
  expect(before).toMatchObject({ plan: { now: 7, over: { is: true } }, answer: 'done' })
  expect(before.worn).toEqual(['Weapon 1'])
  const oldId = (await store.listKept())[0]!.id

  // The new build comes before the new character.
  const way = await wayOf('Monk')
  const build = await store.importText(planOf(way), 'Monk.build')
  expect(build.character).toMatchObject({ className: 'Monk', ascendancy: 'Acolyte of Chayula' })
  expect(build.sets.trees.map(({ title }) => title)).toEqual(
    BEGINS.map((from, at) => `Level ${from}-${ENDS[at]}`)
  )
  await screens()
  expect(useCampaign.getState().answer).not.toBe('done')
  expect(plan()).toMatchObject({ now: 1, over: { is: false } })
  expect(await worn()).toEqual([])

  // A level alone may be of anyone beside them in the game: the first point tells who it is.
  log.entered().area('G1_1', 1).level('Rui', 'Monk', 2)
  await follow()
  expect(plan()).toMatchObject({ now: 1, over: { is: false } })
  log.take(way.trunk[0]!)
  await follow()
  expect(desk.state()).toMatchObject({ className: 'monk', character: { level: 2 } })
  expect(await worn()).toEqual([])
  expect(plan()).toMatchObject({ now: 1, level: 2, over: { is: false } })
  expect(useCampaign.getState().answer).toBeNull()
  for (const { id, steps } of plan().acts) {
    const levels = steps.flatMap(({ level }) => (level === null ? [] : [level]))
    expect([id, levels]).toEqual([id, levels.toSorted((a, b) => a - b)])
    expect(new Set(steps.map((step) => step.id)).size).toBe(steps.length)
  }
  expect(kindsAt(actOf(1).steps, 5)).toContain('piece')
  // The tree of a stage is asked for as the levels give the points, not where the stage begins.
  let asked = 0
  for (const { level, take } of plan().acts.flatMap(({ steps }) =>
    steps.flatMap((step) => (step.kind === 'points' && step.back === 0 ? [step] : []))
  )) {
    asked += take
    expect(asked).toBeLessThanOrEqual(level! - 1 + 24)
  }
  expect(asked).toBeGreaterThan(0)

  // A point to spend comes before the step of the campaign.
  const { result } = renderHook(() => ({ playing: usePlaying(), path: usePath() }))
  await vi.waitFor(() => expect(result.current.playing.view?.road?.id).toBe(plan().next))
  log.level('Rui', 'Monk', 3)
  await follow()
  await vi.waitFor(() => expect(result.current.playing.view?.road).toBeUndefined())
  expect(result.current.playing.view).toMatchObject({ level: 3, following: true })
  expect(result.current.playing.view?.next).not.toBeNull()
  log.take(way.trunk[1]!)
  await follow()
  await vi.waitFor(() => expect(result.current.playing.view?.road?.id).toBe(plan().next))

  // At 41 the bow goes out, with the points that were only for it.
  const held = [...way.trunk.slice(2, 31), ...way.bow]
  log
    .take(...held)
    .area('G3_1', 40)
    .level('Rui', 'Monk', 41)
  await follow()
  const change = plan().acts.flatMap(({ steps }) => steps.filter(({ level }) => level === 41))
  expect(change).toContainEqual(expect.objectContaining({ kind: 'points', back: OF_THE_BOW }))
  expect(change).toContainEqual(expect.objectContaining({ kind: 'piece', slot: 'weapon' }))
  expect(change).toContainEqual(expect.objectContaining({ kind: 'gem', gem: 'Tempest Flurry' }))
  await vi.waitFor(() => expect(result.current.path?.points?.giveBack).toHaveLength(OF_THE_BOW))
  expect(result.current.playing.view?.tree?.giveBack).toBe(OF_THE_BOW)

  await store.use(oldId)
  await vi.waitFor(() => expect(desk.state().className).toBe('witch'))
  await screens()
  expect(useCampaign.getState().answer).toBe('done')
  expect(await worn()).toEqual(before.worn)
  expect(plan()).toEqual(before.plan)
})
