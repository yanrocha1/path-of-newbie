import {
  ATLAS_CLEAR,
  ATLAS_COMPANY,
  ATLAS_DAMAGE,
  ATLAS_DEFENCE,
  ATLAS_GOALS,
  ATLAS_SURVIVAL,
  pointIds,
  type AtlasBuildProfile,
  type AtlasGoal,
  type AtlasPart,
  type AtlasPlan,
  type AtlasPlanOrigin,
  type AtlasStep,
  type AtlasText
} from '../../../../shared/poe2/atlas'
import type { KeptAtlas } from './atlas-whose'

// How what this PC kept of the Atlas is read back: anything damaged is left out.

export type AtlasProgress = {
  /** In the order they were marked. */
  placed: readonly number[]
  /** The option chosen in each placed point that has some. */
  options: Readonly<Record<string, string>>
  /** The plan's points whose question was answered yes. */
  passed: readonly number[]
  plan: AtlasPlan | null
}

export type TreeState = AtlasProgress & {
  /** What each change replaced, the latest last. */
  past: readonly Partial<AtlasProgress>[]
  /** By point, the last line of the game's log that was followed: see `atlas-from-game`. */
  game?: Readonly<Record<string, string>>
}

/** A whole route: what each tree follows in it. */
export type KeptRoute = {
  readonly id: string
  readonly name: AtlasText
  readonly by: 'ai' | 'app' | 'own'
  readonly at: string
  readonly why?: AtlasText
  /** Shown on a card, and never used so far. */
  readonly offered?: true
  readonly plans: Readonly<Record<string, AtlasPlan>>
  /** The trees it was made for, and those it takes out. */
  readonly changed: readonly string[]
  readonly passed: Readonly<Record<string, readonly number[]>>
}

export type AtlasAnswers = {
  profile: AtlasBuildProfile
  /** In the order that matters to the person. */
  goals: readonly AtlasGoal[]
}

export const KEPT_CHANGES = 50
export const EMPTY_TREE: TreeState = { placed: [], options: {}, passed: [], plan: null, past: [] }
export const NO_PROFILE: AtlasBuildProfile = {
  damage: null,
  defence: null,
  clear: null,
  survival: null,
  company: null
}
const ORIGINS: readonly AtlasPlanOrigin[] = ['own', 'chat', 'package', 'build']

type Loose<T> = Partial<Record<keyof T, unknown>>

export const asObject = (value: unknown): object =>
  value && typeof value === 'object' && !Array.isArray(value) ? value : {}

function savedText(value: unknown): AtlasText | undefined {
  if (typeof value === 'number') {
    return { text: '', number: value }
  }
  const { text, neutral, safe, number }: Loose<AtlasText> = asObject(value)
  return typeof text === 'string'
    ? {
        text,
        ...(typeof neutral === 'string' ? { neutral } : {}),
        ...(safe === true ? { safe } : {}),
        ...(typeof number === 'number' ? { number } : {})
      }
    : undefined
}

function savedStep(value: unknown): readonly AtlasStep[] {
  const { point, option, reason, gate, onTheWay }: Loose<AtlasStep> = asObject(value)
  const [id] = pointIds([point]) ?? []
  if (id === undefined) {
    return []
  }
  const texts = { reason: savedText(reason), gate: savedText(gate) }
  return [
    {
      point: id,
      ...(typeof option === 'string' ? { option } : {}),
      ...(texts.reason ? { reason: texts.reason } : {}),
      ...(texts.gate ? { gate: texts.gate } : {}),
      ...(onTheWay === true ? { onTheWay } : {})
    }
  ]
}

function savedPart(value: unknown): readonly AtlasPart[] {
  const { title, goal, warning, why, opinion, steps }: Loose<AtlasPart> = asObject(value)
  const read = Array.isArray(steps) ? steps.flatMap(savedStep) : []
  if (read.length === 0) {
    return []
  }
  const texts = { title: savedText(title), goal: savedText(goal), warning: savedText(warning) }
  return [
    {
      ...(texts.title ? { title: texts.title } : {}),
      ...(texts.goal ? { goal: texts.goal } : {}),
      ...(texts.warning ? { warning: texts.warning } : {}),
      // Written only by this app; the screen skips a rule it has no words for.
      ...(Array.isArray(why) ? { why } : {}),
      ...(opinion === true ? { opinion } : {}),
      steps: read
    }
  ]
}

function savedPlan(value: unknown): AtlasPlan | null {
  const { tree, name, origin, parts }: Loose<AtlasPlan> = asObject(value)
  const read = Array.isArray(parts) ? parts.flatMap(savedPart) : []
  return typeof tree === 'string' && read.length > 0
    ? {
        tree,
        name: savedText(name) ?? { text: '' },
        origin: ORIGINS.find((one) => one === origin) ?? 'imported',
        parts: read
      }
    : null
}

function savedOptions(value: unknown): Readonly<Record<string, string>> {
  return Object.fromEntries(
    Object.entries(asObject(value)).filter(
      (entry): entry is [string, string] => typeof entry[1] === 'string'
    )
  )
}

/** Only what is written in it: an undo step names just what changed. */
function savedChange(value: unknown): Partial<AtlasProgress> {
  const { placed, options, passed, plan }: Loose<AtlasProgress> = asObject(value)
  return {
    ...(placed === undefined ? {} : { placed: pointIds(placed) ?? [] }),
    ...(options === undefined ? {} : { options: savedOptions(options) }),
    ...(passed === undefined ? {} : { passed: pointIds(passed) ?? [] }),
    ...(plan === undefined ? {} : { plan: savedPlan(plan) })
  }
}

export function savedTrees(value: unknown): Readonly<Record<string, TreeState>> {
  return Object.fromEntries(
    Object.entries(asObject(value)).map(([tree, kept]) => {
      const { past, game }: Loose<TreeState> = asObject(kept)
      const followed = savedOptions(game)
      return [
        tree,
        {
          ...EMPTY_TREE,
          ...savedChange(kept),
          past: Array.isArray(past) ? past.slice(-KEPT_CHANGES).map(savedChange) : [],
          ...(Object.keys(followed).length > 0 ? { game: followed } : {})
        }
      ]
    })
  )
}

export function savedAnswers(value: unknown): AtlasAnswers {
  const saved: Loose<AtlasAnswers> = asObject(value)
  const written: Loose<AtlasBuildProfile> = asObject(saved.profile)
  const one = <T>(said: unknown, known: readonly T[]): T | null =>
    known.find((item) => item === said) ?? null
  const goals: readonly unknown[] = Array.isArray(saved.goals) ? saved.goals : []
  return {
    profile: {
      damage: one(written.damage, ATLAS_DAMAGE),
      defence: one(written.defence, ATLAS_DEFENCE),
      clear: one(written.clear, ATLAS_CLEAR),
      survival: one(written.survival, ATLAS_SURVIVAL),
      company: one(written.company, ATLAS_COMPANY)
    },
    goals: [...new Set(goals.flatMap((goal) => one(goal, ATLAS_GOALS) ?? []))]
  }
}

const MAKERS = ['ai', 'app', 'own'] as const

function savedRoute(value: unknown): readonly KeptRoute[] {
  const { id, name, by, at, why, offered, plans, changed, passed }: Loose<KeptRoute> =
    asObject(value)
  if (typeof id !== 'string') {
    return []
  }
  const reason = savedText(why)
  return [
    {
      id,
      name: savedText(name) ?? { text: '' },
      by: MAKERS.find((one) => one === by) ?? 'own',
      at: typeof at === 'string' ? at : '',
      ...(reason ? { why: reason } : {}),
      ...(offered === true ? { offered } : {}),
      plans: Object.fromEntries(
        Object.entries(asObject(plans)).flatMap(([tree, plan]) => {
          const read = savedPlan(plan)
          return read ? [[tree, read]] : []
        })
      ),
      changed: Array.isArray(changed) ? changed.filter((one) => typeof one === 'string') : [],
      passed: Object.fromEntries(
        Object.entries(asObject(passed)).map(([tree, points]) => [tree, pointIds(points) ?? []])
      )
    }
  ]
}

export const textsIn = (value: unknown): readonly string[] =>
  Array.isArray(value) ? value.filter((one) => typeof one === 'string') : []

const isMoment = (value: unknown): value is string =>
  typeof value === 'string' && !Number.isNaN(Date.parse(value))

export function savedAtlas(value: unknown): KeptAtlas {
  const { label, trees, answers, level, at, isApart, ...more }: Loose<KeptAtlas> = asObject(value)
  const { route, before, routeAt, isOtherLeague } = more
  const players = textsIn(more.players)
  const routes = Array.isArray(more.routes) ? more.routes.flatMap(savedRoute) : []
  return {
    label: typeof label === 'string' ? label : '',
    trees: savedTrees(trees),
    answers: savedAnswers(answers),
    ...(typeof level === 'number' ? { level } : {}),
    ...(isMoment(at) ? { at } : {}),
    ...(isApart === true ? { isApart } : {}),
    ...(isOtherLeague === true ? { isOtherLeague } : {}),
    ...(players.length > 0 ? { players } : {}),
    ...(routes.length > 0 ? { routes } : {}),
    ...(typeof route === 'string' ? { route } : {}),
    ...(typeof before === 'string' ? { before } : {}),
    ...(isMoment(routeAt) ? { routeAt } : {})
  }
}

/** The answers to the plan's questions, and the reasons the rules took from the answers. */
function changeForgotten<T extends Partial<AtlasProgress>>(change: T): T {
  const { passed, plan } = change
  return {
    ...change,
    ...(passed ? { passed: [] } : {}),
    ...(plan ? { plan: { ...plan, parts: plan.parts.map(({ why: _why, ...part }) => part) } } : {})
  }
}

/** The same, of the routes kept beside the one in use. */
export const routesForgotten = (routes: readonly KeptRoute[]): readonly KeptRoute[] =>
  routes.map((route) => ({
    ...route,
    passed: {},
    plans: Object.fromEntries(
      Object.entries(route.plans).map(([tree, plan]) => [tree, changeForgotten({ plan }).plan])
    )
  }))

/** The points and the plan stay; nothing the person answered does, not even in what can be undone. */
export function treesForgotten(
  trees: Readonly<Record<string, TreeState>>
): Readonly<Record<string, TreeState>> {
  return Object.fromEntries(
    Object.entries(trees).map(([tree, state]) => [
      tree,
      {
        ...changeForgotten(state),
        past: state.past
          .filter((change) => Object.keys(change).some((key) => key !== 'passed'))
          .map(changeForgotten)
      }
    ])
  )
}

/** Always later than every change before: the last route chosen is told by its time alone. */
export function nextMoment(atlases: Readonly<Record<string, { readonly at?: string }>>): string {
  const last = Math.max(0, ...Object.values(atlases).map(({ at }) => Date.parse(at ?? '') || 0))
  const now = Date.now()
  // A clock put back by hours is not followed forever.
  return new Date(last >= now && last - now < 1000 ? last + 1 : now).toISOString()
}
