import { planSteps, waysTo } from './atlas-paths'
import { stepsProblem, stepsUnknownOrRepeated, type AtlasStepsProblem } from './atlas-steps-check'
import type { AtlasShownPart, AtlasShownStep } from './atlas-spoilers'
import {
  ATLAS_SUGGESTION_STEPS,
  type AtlasAside,
  type AtlasGraph,
  type AtlasPart,
  type AtlasPlan,
  type AtlasPlanProblem,
  type AtlasPlanResult,
  type AtlasStep,
  type AtlasSuggestionResult,
  type AtlasText,
  type AtlasTree
} from './atlas-types'

const FORMAT = 'path-of-newbie/atlas-plan'
export const ATLAS_PLAN_TEXT_LIMIT = 262_144
export const ATLAS_PLAN_NAME_LIMIT = 60
const SENTENCE_LIMIT = 300
/** As many as a tree can have points, so a route of this app is never refused for its size. */
const MOST_STEPS = 3000
/** How long each text of a copy may be: shorter ones are tried until the whole copy fits. */
const COPY_LENGTHS = [SENTENCE_LIMIT, 160, 80, 40, 0] as const

/** One line of plain letters: it came from somebody else. */
function plainLine(value: unknown, limit: number): string {
  return typeof value === 'string'
    ? value
        .replace(/[\p{C}\s]+/gu, ' ')
        .trim()
        .slice(0, limit)
    : ''
}

export function planName(value: unknown): string {
  return plainLine(value, ATLAS_PLAN_NAME_LIMIT)
}

export function pointIds(value: unknown): readonly number[] | null {
  return Array.isArray(value) && value.every((id) => Number.isSafeInteger(id) && id >= 0)
    ? [...new Set<number>(value)]
    : null
}

type Loose<K extends string> = Partial<Record<K, unknown>>

const asObject = (value: unknown): object | null =>
  value && typeof value === 'object' && !Array.isArray(value) ? value : null

/** Never `safe` nor `neutral`: only this app's own data says what has no spoiler. */
function unread<K extends string>(name: K, value: unknown): Partial<Record<K, AtlasText>> {
  const text = plainLine(value, SENTENCE_LIMIT)
  const found: Partial<Record<K, AtlasText>> = {}
  if (text) {
    found[name] = { text }
  }
  return found
}

/** The option's code, or its place in the point's list from 1: a copy hides a code that can say too
 *  much. A place that is not there becomes an option nobody knows. */
function optionId(tree: AtlasGraph, point: number, option: unknown): string | null | undefined {
  if (typeof option === 'number') {
    return tree.nodes[String(point)]?.options[option - 1]?.id ?? ''
  }
  return option === undefined || typeof option === 'string' ? option : null
}

function looseSteps(
  tree: AtlasGraph,
  value: unknown,
  most: number = MOST_STEPS
): readonly AtlasStep[] | null {
  if (!Array.isArray(value) || value.length > most) {
    return null
  }
  const steps: AtlasStep[] = []
  for (const item of value) {
    const { point, option: said, reason, gate }: Loose<keyof AtlasStep> = asObject(item) ?? {}
    const [id] = pointIds([point]) ?? []
    const option = id === undefined ? null : optionId(tree, id, said)
    if (id === undefined || option === null) {
      return null
    }
    steps.push({
      point: id,
      ...(option === undefined ? {} : { option }),
      ...unread('reason', reason),
      ...unread('gate', gate)
    })
  }
  return steps
}

function looseParts(tree: AtlasGraph, value: unknown): readonly AtlasPart[] | null {
  if (!Array.isArray(value) || value.length > MOST_STEPS) {
    return null
  }
  const parts: AtlasPart[] = []
  for (const item of value) {
    const { title, goal, warning, steps }: Loose<keyof AtlasPart> = asObject(item) ?? {}
    const read = looseSteps(tree, steps)
    if (!read) {
      return null
    }
    if (read.length > 0) {
      parts.push({
        ...unread('title', title),
        ...unread('goal', goal),
        ...unread('warning', warning),
        steps: read
      })
    }
  }
  return parts
}

const refused = (
  problem: AtlasPlanProblem
): { readonly ok: false; readonly problem: AtlasPlanProblem } => ({ ok: false, problem })

const told = ({ code, points }: AtlasStepsProblem): AtlasPlanProblem =>
  code === 'empty' || code === 'not-connected' ? { code } : { code, count: points.length }

/** Reads the text of a plan somebody shared. It is only data, and nothing of it is kept if wrong. */
export function readPlanText(tree: AtlasGraph, text: string): AtlasPlanResult {
  if (text.length > ATLAS_PLAN_TEXT_LIMIT) {
    return refused({ code: 'too-large' })
  }
  let written: Loose<'format' | 'name' | 'tree' | 'parts'> | null
  try {
    written = asObject(JSON.parse(text))
  } catch {
    return refused({ code: 'unreadable' })
  }
  const parts = written?.format === FORMAT ? looseParts(tree, written.parts) : null
  if (!written || !parts) {
    return refused({ code: 'unreadable' })
  }
  // Without the tree's code, which the copy leaves out when it can say too much, the points decide.
  if (written.tree !== undefined && written.tree !== tree.id) {
    return refused({ code: 'other-tree' })
  }
  const problem = stepsProblem(
    tree,
    parts.flatMap((part) => part.steps),
    []
  )
  return problem
    ? refused(told(problem))
    : {
        ok: true,
        plan: { tree: tree.id, name: { text: planName(written.name) }, origin: 'imported', parts }
      }
}

type SuggestedNow = {
  readonly plan: AtlasPlan | null
  readonly placed: readonly number[]
  readonly options: Readonly<Record<string, string>>
}

/** Null for a step that is new to the person, and `done` for one they already did. */
function knownAs(
  { point, option }: AtlasStep,
  route: ReadonlyMap<number, AtlasStep>,
  { placed, options }: SuggestedNow
): AtlasAside['why'] | 'done' | null {
  const isPlaced = placed.includes(point)
  const chosen = Object.hasOwn(options, point) ? options[point] : undefined
  if (isPlaced && (option === undefined || option === chosen)) {
    return 'done'
  }
  const asked = route.get(point)
  if (!asked) {
    return null
  }
  return option === undefined || option === asked.option ? 'in-route' : 'other-option'
}

/**
 * The conversation's way in. What the AI proposes goes after what the plan has, as a part marked as
 * its opinion; it is checked like a shared plan, on top of the person's points. A step the route
 * already has is no mistake: it only says to follow the route.
 */
export function readSuggestedSteps(
  tree: AtlasGraph,
  suggestion: unknown,
  now: SuggestedNow
): AtlasSuggestionResult {
  const written: Loose<'tree' | 'title' | 'steps'> = asObject(suggestion) ?? {}
  const steps = looseSteps(tree, written.steps, ATLAS_SUGGESTION_STEPS)
  if (!steps) {
    return refused({ code: 'unreadable' })
  }
  if (written.tree !== tree.id) {
    return refused({ code: 'other-tree' })
  }
  const wrong = stepsUnknownOrRepeated(tree, steps)
  if (wrong) {
    return refused(told(wrong))
  }
  const route = new Map(planSteps(now.plan).map((step) => [step.point, step]))
  const fresh: AtlasStep[] = []
  const aside: AtlasAside[] = []
  for (const step of steps.filter(({ point }) => !tree.starts.includes(point))) {
    const why = knownAs(step, route, now)
    if (why === null) {
      fresh.push(step)
    } else if (why !== 'done') {
      aside.push({ step, why })
    }
  }
  if (fresh.length === 0 && aside.length > 0) {
    return { ok: true, plan: now.plan, part: null, aside }
  }
  const problem = stepsProblem(tree, fresh, [...now.placed, ...route.keys()])
  if (problem) {
    return refused(told(problem))
  }
  const part: AtlasPart = { ...unread('title', written.title), opinion: true, steps: fresh }
  const plan = now.plan ?? { tree: tree.id, name: { text: '' }, origin: 'chat' as const, parts: [] }
  return { ok: true, plan: { ...plan, parts: [...plan.parts, part] }, part, aside }
}

/** Of what the AI wrote, the steps a yes took in: an answer already decided shows them again. */
export function suggestedPart(
  tree: AtlasGraph,
  suggestion: unknown,
  points: readonly number[]
): AtlasPart | null {
  const written: Loose<'title' | 'steps'> = asObject(suggestion) ?? {}
  const all = looseSteps(tree, written.steps, ATLAS_SUGGESTION_STEPS) ?? []
  const steps = all.filter(({ point }) => points.includes(point))
  return steps.length > 0 ? { ...unread('title', written.title), opinion: true, steps } : null
}

function cut(text: string | null | undefined, limit: number): string | undefined {
  if (!text || text.length <= limit) {
    return text || undefined
  }
  // Never half of a letter that takes two places, which would not be read back.
  return `${text.slice(0, Math.max(limit - 1, 0)).replace(/[\uD800-\uDBFF]$/, '')}…`
}

/**
 * Takes the plan as the screen shows it, so a copy never carries a hidden name, nor a code that can
 * say the same. Whoever pastes it may have no points: the way from the start goes in the text,
 * through the points the person already has. Long texts are cut, with "…", until `readPlanText`
 * takes the copy.
 */
export function writePlanText(
  tree: AtlasTree,
  name: string,
  parts: readonly AtlasShownPart[],
  now: { readonly placed: readonly number[]; readonly options: Readonly<Record<string, string>> }
): string {
  const optionOf = (
    point: number,
    id: string | null | undefined,
    limit: number
  ): string | number | undefined => {
    const options = tree.nodes[String(point)]?.options ?? []
    const at = options.findIndex((option) => option.id === id)
    return options[at]?.codeHidden || (options[at] && limit === 0) ? at + 1 : options[at]?.id
  }
  const own = new Map<number, AtlasShownStep>()
  for (const step of parts.flatMap(({ steps }) => steps)) {
    own.set(step.point, own.get(step.point) ?? step)
  }
  const ways = waysTo(tree, [...own.keys()], [], new Set(now.placed))
  const wayOf = new Map([...own.keys()].map((point, index) => [point, ways[index] ?? []]))
  const copy = (limit: number): string =>
    JSON.stringify({
      format: FORMAT,
      tree: tree.codeHidden ? undefined : tree.id,
      name: planName(name),
      parts: parts.map(({ title, goal, warning, steps }) => ({
        title: limit === 0 ? undefined : cut(title, limit),
        goal: limit === 0 ? undefined : cut(goal, limit),
        warning: cut(warning, limit),
        steps: steps
          .flatMap(({ point }) => wayOf.get(point) ?? [])
          .map((point) => {
            const step = own.get(point)
            return {
              point,
              option: optionOf(point, step?.option ?? now.options[String(point)], limit),
              reason: limit === 0 ? undefined : cut(step?.reason, limit),
              // A question or a warning always stays, even without room for its words.
              gate: cut(step?.gate, limit)
            }
          })
      }))
    })
  let text = ''
  for (const limit of COPY_LENGTHS) {
    text = copy(limit)
    if (text.length <= ATLAS_PLAN_TEXT_LIMIT) {
      break
    }
  }
  return text
}
