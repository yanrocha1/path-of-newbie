import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { PiecesChange } from '../../../shared/poe2/live/character-shots'
import type { Poe2EnginePhaseSnapshot, Poe2PhaseSelection } from '../../../shared/poe2/engine'
import { BuildReader } from '../build/build-reader'
import { Poe2BuildStore } from '../build/build-store'
import { plannerGameDataReader } from '../build/planner-game-data'
import type { PobEngineController } from '../engine/pob-engine-controller'
import { GAVE_WAY, type PatientLoan } from '../engine/pob-engine-loan'
import { getPobEngineResourcePaths } from '../engine/pob-engine-paths'
import type { PobEngineService } from '../engine/pob-engine-service'
import { PathDesk } from '../paths/path-desk'
import { supportGemReader } from '../swap/support-gems'
import { PRETEND_TREE, pretendEngine } from '../swap/swap-pretend.test-support'
import { BuildTools, type BuildToolParts } from './build-tools'
import type { Poe2CompactTree } from '../../../shared/poe2/tree'
import { buildChooser, type PersonNow } from './choose-build'
import { Drafts } from './drafts'
import { itemBaseReader } from './item-bases'
import { effectReader } from './engine-effects'
import { modifierReader } from './engine-names'
import { buildMeasurer } from './measure-build'

const { pobRoot } = getPobEngineResourcePaths()
const game = plannerGameDataReader(pobRoot)
const readSupports = supportGemReader(pobRoot)
const readBases = itemBaseReader(pobRoot)
const modifiers = modifierReader(pobRoot)
const effects = effectReader(pobRoot)

/** The invented tree, with the start of another ascendancy of the same class. */
const TREE: Poe2CompactTree = {
  ...PRETEND_TREE,
  nodes: {
    ...PRETEND_TREE.nodes,
    20: {
      id: 20,
      x: 0,
      y: 0,
      name: 'Blood Mage',
      kind: 'ascendancy-start',
      stats: [],
      edges: [21],
      ascendancy: 'Blood Mage'
    },
    21: {
      id: 21,
      x: 0,
      y: 0,
      name: 'Blood Power',
      kind: 'notable',
      stats: [],
      edges: [20],
      ascendancy: 'Blood Mage'
    }
  }
}

export type PretendMain = {
  readonly name: string
  readonly place: number
  readonly damage: number
}

export type PretendLending = Pick<PobEngineService, 'borrowAside'> & {
  /** The texts it read, in order. */
  readonly loaded: string[]
  /** Runs as a build is loaded: it may throw, wait or say that an item was copied. */
  onLoad: (xml: string) => void | Promise<void>
  /** Somebody copied an item: the next one who asks gives way once. */
  copied: boolean
  /** The game would not accept any support where it was put. */
  refusesSupports: boolean
  /** The main skill it ends with, when it matters: its name, its place in the engine's list, its damage. */
  mainSkill: null | ((xml: string, asked: number | undefined) => PretendMain)
  /** What the engine says a build counts; it may throw. */
  facts: () => { readonly resistancePenalty: number; readonly chaosImmune: boolean }
}

const withMain = (
  read: Poe2EnginePhaseSnapshot,
  { name, place, damage }: PretendMain
): Poe2EnginePhaseSnapshot => ({
  ...read,
  stats: {
    ...read.stats,
    phase: { ...read.stats.phase, mainSkill: name, mainSocketGroup: place },
    offence: { ...read.stats.offence, fullDps: 0, combinedDps: damage, totalDps: damage }
  }
})

/** Lends an engine that only counts, by the same rules as the real one: who is told that an item waits
 *  gives way and begins again. */
export function pretendLending(): PretendLending {
  const engine = pretendEngine()
  const lending: PretendLending = {
    loaded: [],
    onLoad: () => {},
    copied: false,
    refusesSupports: false,
    mainSkill: null,
    facts: () => ({ resistancePenalty: 60, chaosImmune: false }),
    async borrowAside<T>(loan: PatientLoan<T>, patience?: { readonly signal?: AbortSignal }) {
      let xml = ''
      const controller = {
        loadBuild: async (text: string) => {
          lending.loaded.push(text)
          await lending.onLoad(text)
          xml = text
        },
        selectPhase: async (phase: Poe2PhaseSelection) => {
          const data = await engine.read('', xml, Object({}))
          const main = lending.mainSkill?.(xml, phase.mainSocketGroup)
          return { data: main && 'stats' in data ? withMain(data, main) : data }
        },
        read: async () => ({ facts: lending.facts() }),
        swapSupport: async ({ gemId }: { gemId?: string }) => {
          if (gemId && lending.refusesSupports) {
            throw new Error('support incompativel')
          }
        },
        undo: async () => undefined
      }
      for (;;) {
        patience?.signal?.throwIfAborted()
        const found = await loan(controller as unknown as PobEngineController, '', () => {
          const { copied } = lending
          return copied
        })
        if (found !== GAVE_WAY) {
          return found as T
        }
        lending.copied = false
      }
    }
  }
  return lending
}

export type Workshop = {
  readonly tools: BuildTools
  readonly store: Poe2BuildStore
  /** What the window asks of each card. */
  readonly offers: PathDesk
  readonly lending: PretendLending
  /** What the AI would be answered. */
  readonly ask: (tool: string, args: unknown, chat?: string) => ReturnType<BuildTools['run']>
}

type Lent = {
  readonly store: Poe2BuildStore
  readonly engine: Pick<PobEngineService, 'borrowAside'>
  readonly readTree: BuildToolParts['readTree']
}
type Situation = {
  readonly person?: PersonNow
  readonly change?: PiecesChange | null
  readonly mostTimeMs?: number
  readonly now?: () => number
}

/** The AI's tools as the app puts them together, with any engine. */
export function toolsWith(
  { store, engine, readTree }: Lent,
  { person = 'not-known', change = null, mostTimeMs, now }: Situation = {}
): { readonly tools: BuildTools; readonly offers: PathDesk } {
  const measurer = buildMeasurer(engine)
  const drafts = new Drafts()
  const offers = new PathDesk({ store, measure: null, changed: () => {} })
  const reader = new BuildReader({ now: () => new Date().toISOString() })
  const tools = new BuildTools({
    person: async () => person,
    change: async () => change,
    choose: buildChooser({ store, reader, person: async () => person, game, drafts, measurer }),
    drafts,
    offers,
    measurer,
    readTree,
    names: async () => ({
      game: await game(),
      supports: await readSupports(),
      bases: await readBases(),
      effects,
      modifiers
    }),
    ...(mostTimeMs && { mostTimeMs }),
    ...(now && { now })
  })
  return { tools, offers }
}

/** The tools with an engine that only counts, and a store on the disk of the tests. */
export async function withWorkshop(
  work: (workshop: Workshop) => Promise<void>,
  { person, change, mostTimeMs, now }: Situation = {}
): Promise<void> {
  const userDataDir = await mkdtemp(path.join(tmpdir(), 'poe2-build-tools-'))
  try {
    const store = new Poe2BuildStore({ userDataDir })
    const lending = pretendLending()
    const { tools, offers } = toolsWith(
      { store, engine: lending, readTree: async () => TREE },
      { person, change, mostTimeMs, now }
    )
    const ask: Workshop['ask'] = (tool, args, chat = 'chat') => tools.run(tool, args, chat)
    await work({ tools, store, offers, lending, ask })
  } finally {
    await rm(userDataDir, { recursive: true, force: true, maxRetries: 5 })
  }
}
