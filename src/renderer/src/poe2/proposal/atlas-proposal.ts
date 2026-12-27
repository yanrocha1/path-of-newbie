import { create } from 'zustand'
import {
  atlasWithin,
  pointIds,
  readSuggestedSteps,
  type AtlasPackage,
  type AtlasPlan,
  type AtlasSuggestionResult,
  type AtlasTree
} from '../../../../shared/poe2/atlas'
import { useAtlasData } from '../atlas/atlas-data'
import { changeAtlas, treeProgress } from '../atlas/atlas-progress'
import { asObject } from '../atlas/atlas-saved'
import { currentAtlasId } from '../atlas/atlas-store'
import { isAtlasInDoubt } from '../atlas/atlas-whose'

// What became of the Atlas steps of each answer. The steps themselves stay in the answer: here there
// are only numbers, so nothing the AI wrote is kept twice.

export type AtlasCard = {
  readonly chat: string
  /** The answer's place in the conversation. */
  readonly at: number
  /** Whose Atlas it was made for: another build's is never changed. */
  readonly atlas: string
  readonly decision: 'pending' | 'accepted' | 'undone'
  /** The steps fitted when the card first showed. */
  readonly fitted: boolean
  /** The points a yes put in the route. */
  readonly added: readonly number[]
  /** Those of them whose question was already answered before the yes. */
  readonly passed: readonly number[]
}
type Cards = Readonly<Record<string, AtlasCard>>

const STORAGE_KEY = 'poe2.atlas-cards.v1'
const KEPT = 200

function savedCard(value: unknown): AtlasCard | null {
  const saved: Partial<Record<keyof AtlasCard, unknown>> = asObject(value)
  const { chat, at, atlas, decision } = saved
  return typeof chat === 'string' &&
    typeof at === 'number' &&
    typeof atlas === 'string' &&
    (decision === 'pending' || decision === 'accepted' || decision === 'undone')
    ? {
        chat,
        at,
        atlas,
        decision,
        fitted: saved.fitted === true,
        added: pointIds(saved.added) ?? [],
        passed: pointIds(saved.passed) ?? []
      }
    : null
}

export function readAtlasCards(): Cards {
  try {
    const saved = Object.entries(asObject(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')))
    return Object.fromEntries(
      saved.flatMap(([id, value]) => {
        const card = savedCard(value)
        return card ? [[id, card]] : []
      })
    )
  } catch {
    return {}
  }
}

export const useAtlasCards = create<Cards>(() => readAtlasCards())

function keep(id: string, card: AtlasCard): void {
  const { [id]: _old, ...others } = useAtlasCards.getState()
  const next = Object.fromEntries([...Object.entries(others).slice(1 - KEPT), [id, card]])
  useAtlasCards.setState(next, true)
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch (error) {
    // It then asks again when the app opens; it still changes nothing by itself.
    console.error('[poe2] the answer to the Atlas steps was not kept', error)
  }
}

/** The first time a card shows: from here on it belongs to the Atlas on the screen. */
export function noteAtlasCard(
  id: string,
  { chat, at, fitted }: Pick<AtlasCard, 'chat' | 'at' | 'fitted'>
): void {
  const atlas = currentAtlasId()
  if (!useAtlasCards.getState()[id] && !isAtlasInDoubt(atlas)) {
    keep(id, { chat, at, atlas, decision: 'pending', fitted, added: [], passed: [] })
  }
}

/** A newer card was already seen: an old page of the conversation can be on the screen alone. */
export function hasNewerCard(cards: Cards, { chat, at }: Pick<AtlasCard, 'chat' | 'at'>): boolean {
  return Object.values(cards).some((card) => card.chat === chat && card.at > at)
}

/** A tree by its place in the list, from 1, which is how the AI knows it, or by its code. */
export function suggestedTree(
  atlas: AtlasPackage | null,
  suggestion: unknown
): AtlasTree | undefined {
  const { tree: asked }: { tree?: unknown } = asObject(suggestion)
  const trees = atlas ? atlasWithin(atlas, false) : []
  return typeof asked === 'number' ? trees[asked - 1] : trees.find(({ id }) => id === asked)
}

/** The steps on top of what the person has at this moment, checked as data from outside. */
export function readAtlasSteps(
  tree: AtlasTree,
  suggestion: unknown,
  now: Parameters<typeof readSuggestedSteps>[2]
): AtlasSuggestionResult {
  return readSuggestedSteps(tree, { ...asObject(suggestion), tree: tree.id }, now)
}

/** The plan only changes here, when the person says so. False when the steps no longer fit. */
export function acceptAtlasSteps(id: string, suggestion: unknown): boolean {
  const card = useAtlasCards.getState()[id]
  const tree = suggestedTree(useAtlasData.getState().atlas, suggestion)
  if (!card || !tree || card.decision === 'accepted' || card.atlas !== currentAtlasId()) {
    return false
  }
  const { plan, placed, options, passed } = treeProgress(tree.id)
  const read = readAtlasSteps(tree, suggestion, { plan, placed, options })
  if (!read.ok || !read.part) {
    return false
  }
  const added = read.part.steps.map(({ point }) => point)
  changeAtlas(tree.id, { plan: read.plan })
  keep(id, {
    ...card,
    decision: 'accepted',
    added,
    passed: passed.filter((point) => added.includes(point))
  })
  return true
}

/** Only while the steps are still the end of the route: nothing the person did after hangs on them. */
export function canTakeBack(plan: AtlasPlan | null, added: readonly number[]): boolean {
  const last = plan?.parts.at(-1)
  return (
    last?.opinion === true &&
    last.steps.length === added.length &&
    last.steps.every(({ point }, index) => point === added[index])
  )
}

/** Takes the steps out, with the answers the person gave to their questions meanwhile. */
function takeBack(tree: string, { added, passed: had }: AtlasCard): boolean {
  const { plan, passed } = treeProgress(tree)
  if (!plan || !canTakeBack(plan, added)) {
    return false
  }
  const parts = plan.parts.slice(0, -1)
  const kept = passed.filter((point) => !added.includes(point) || had.includes(point))
  changeAtlas(tree, {
    // A route that began with these steps goes away with them.
    plan: parts.length === 0 && plan.origin === 'chat' ? null : { ...plan, parts },
    ...(kept.length === passed.length ? {} : { passed: kept })
  })
  return true
}

/** "No, thanks", or the way back of a yes. */
export function refuseAtlasSteps(id: string, suggestion: unknown): void {
  const card = useAtlasCards.getState()[id]
  const tree = suggestedTree(useAtlasData.getState().atlas, suggestion)
  if (
    card &&
    tree &&
    card.atlas === currentAtlasId() &&
    (card.decision === 'pending' || (card.decision === 'accepted' && takeBack(tree.id, card)))
  ) {
    keep(id, { ...card, decision: 'undone', added: [], passed: [] })
  }
}
