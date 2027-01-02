import type { LevelingPlan, LevelingStep } from '../leveling'
import type { GlanceSnapshot } from './glance'
import type { PanelAtlas, PanelReport, PanelStep } from './panel-report'
import type { PlayingTree } from './playing'
import type { PlayingNext } from './playing-sets'

export const PANEL_TABS = ['now', 'tree', 'campaign', 'atlas', 'items'] as const
export type PanelTab = (typeof PANEL_TABS)[number]

/** The one big thing of the first tab. */
export type PanelNow =
  /** The app has not said anything since the panel opened. */
  | { readonly is: 'waiting' }
  | { readonly is: 'no-build' }
  /** Who plays, or how many points they have, is not known: only the app can ask it. */
  | { readonly is: 'who' | 'how-many' }
  | {
      readonly is: 'point'
      readonly next: PlayingNext
      readonly tree: PlayingTree
      /** The other thing to do is still said, in one line under it. */
      readonly also: PanelAlso | null
    }
  | { readonly is: 'must' | 'step'; readonly step: PanelStep; readonly after: readonly PanelStep[] }
  /** `lacksBuild`: the invitation to bring one is still said, in one line under it. */
  | { readonly is: 'atlas'; readonly atlas: PanelAtlas; readonly lacksBuild: boolean }
  | { readonly is: 'better'; readonly better: NonNullable<PanelReport['better']> }
  | { readonly is: 'rest'; readonly soon: PanelReport['soon'] }

/** What cannot be left behind in the campaign; in the endgame, the next point of the Atlas. */
export type PanelAlso =
  | { readonly is: 'campaign'; readonly step: PanelStep }
  | { readonly is: 'atlas'; readonly atlas: PanelAtlas }

const MOST_AFTER = 3

/** What comes after it in the same act, of what is still to do. */
function afterIn({ act }: PanelReport, { id }: PanelStep): readonly PanelStep[] {
  const steps = act?.steps ?? []
  const at = steps.findIndex((one) => one.id === id)
  return steps
    .slice(at + 1)
    .filter((one) => !one.isDone && one.id !== id)
    .slice(0, MOST_AFTER)
}

function alsoOf(panel: PanelReport | null | undefined, must: PanelStep | null): PanelAlso | null {
  if (must) {
    return { is: 'campaign', step: must }
  }
  return panel?.isEndgame && panel.atlas ? { is: 'atlas', atlas: panel.atlas } : null
}

/** In this order: a point to spend; in the campaign, what cannot be left behind and then the next step; in
 *  the endgame, the next point of the Atlas and then the next improvement. Never nothing. */
export function nowOf(snapshot: GlanceSnapshot | null): PanelNow {
  if (!snapshot) {
    return { is: 'waiting' }
  }
  const { playing, panel } = snapshot
  if (!playing?.tree || playing.example) {
    return panel?.isEndgame && panel.atlas
      ? { is: 'atlas', atlas: panel.atlas, lacksBuild: true }
      : { is: 'no-build' }
  }
  const { next, tree } = playing
  const isEndgame = panel?.isEndgame === true
  const must = isEndgame ? null : (panel?.must ?? null)
  if (next && (panel?.hasPoint ?? true)) {
    return { is: 'point', next, tree, also: alsoOf(panel, must) }
  }
  if (!next && tree.estimated && tree.ahead.length === 0) {
    return { is: tree.unseen ? 'who' : 'how-many' }
  }
  if (!panel) {
    return { is: 'rest', soon: null }
  }
  const step = isEndgame ? null : panel.step
  if (must) {
    return { is: 'must', step: must, after: afterIn(panel, must) }
  }
  if (step) {
    return { is: 'step', step, after: afterIn(panel, step) }
  }
  if (isEndgame && panel.atlas) {
    return { is: 'atlas', atlas: panel.atlas, lacksBuild: false }
  }
  return isEndgame && panel.better
    ? { is: 'better', better: panel.better }
    : { is: 'rest', soon: panel.soon }
}

/** Only the tabs that have something to show at this moment: the campaign and the Atlas never together. */
export function tabsOf(
  snapshot: GlanceSnapshot | null,
  items: { readonly copies: boolean; readonly some: boolean }
): readonly PanelTab[] {
  const panel = snapshot?.panel ?? null
  const playing = snapshot?.playing
  const has: Record<PanelTab, boolean> = {
    now: true,
    tree: Boolean(playing?.tree && !playing.example && !playing.tree.elsewhere),
    campaign: panel !== null && !panel.isEndgame && (panel.act?.steps.length ?? 0) > 0,
    atlas: panel?.isEndgame === true && panel.atlas !== null,
    items: items.copies || items.some
  }
  return PANEL_TABS.filter((tab) => has[tab])
}

/** What only the level asks is late for this many levels, and then it was done or was skipped. */
const LEVELS_TO_DO_IT = 3
const KEPT_FOR_GOOD = ['bonus'] as const
const NEW_GEM = ['gem', 'support'] as const
const NEW_PIECE = ['piece'] as const

/** What is a loss to leave behind, and can be done already: a permanent bonus they surely lack, then a new
 *  gem, then a piece to change. Nobody is warned of a bonus they may have. */
export function mustNotMiss(plan: LevelingPlan): LevelingStep | null {
  const { level, now } = plan
  const steps = plan.acts.filter(({ id }) => id <= now).flatMap((act) => act.steps)
  const next = steps.find(({ id }) => id === plan.next)
  const isDue = (step: LevelingStep): boolean =>
    (step.state === 'now' || step.state === 'later') &&
    (step === next ||
      (step.kind !== 'bonus' &&
        step.level !== null &&
        level !== null &&
        step.level <= level &&
        step.level >= level - LEVELS_TO_DO_IT))
  const due = steps.filter(isDue)
  const firstOf = (kinds: readonly LevelingStep['kind'][]): LevelingStep | undefined =>
    due.find((step) => step === next && kinds.includes(step.kind)) ??
    due.find(({ kind }) => kinds.includes(kind))
  return firstOf(KEPT_FOR_GOOD) ?? firstOf(NEW_GEM) ?? firstOf(NEW_PIECE) ?? null
}
