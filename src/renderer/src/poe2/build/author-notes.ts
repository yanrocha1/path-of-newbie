import { useMemo } from 'react'
import type { Poe2PlannerNote, Poe2PlannerPlan } from '../../../../shared/poe2/build'
import { fileSlot, gemsIn, treeIn } from '../../../../shared/poe2/build/build-view'
import type { BuildPhase } from '../../../../shared/poe2/build/phases'
import {
  looseNotes,
  notesOf,
  type LevelWords,
  type NotedStage
} from '../../../../shared/poe2/build/planner-notes'
import { withoutCampaignNames } from '../../../../shared/poe2/leveling'
import type { ItemSlot } from '../../../../shared/poe2/highlight-targets'
import { useGameWords } from '../game-tip/use-game-words'
import type { Poe2Texts } from '../i18n/texts'
import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useBuild } from './current-build'
import { usePhases } from './PhaseStrip'

const LAST_LEVEL = 100
const NONE: readonly string[] = []

/** What only the game's build file has, while such a build is on the screen, with no name of the
 *  campaign in what its author wrote while the person wants no spoilers. */
export function usePlannerPlan(): Poe2PlannerPlan | null {
  const isBuild = usePoe2Preferences((state) => state.character === 'build')
  const source = useBuild((state) => state.build?.source)
  const spoilers = usePoe2Preferences((state) => state.spoilers)
  const plan = isBuild && source?.kind === 'planner' ? source.plan : null
  return useMemo(
    () =>
      plan && !spoilers
        ? {
            ...plan,
            notes: plan.notes.map((note) => ({ ...note, text: withoutCampaignNames(note.text) }))
          }
        : plan,
    [plan, spoilers]
  )
}

export const stageOf = (phase: Pick<BuildPhase, 'level' | 'until'> | null): NotedStage => {
  const until = phase?.until ?? LAST_LEVEL
  return { level: phase?.level ?? until, until }
}

export const levelWords =
  (t: Poe2Texts['t']): LevelWords =>
  (from, to) =>
    from === to ? t('phaseLevel', { n: from }) : t('phaseLevels', { n: from, to })

export const gemNotes = (
  plan: Poe2PlannerPlan | null,
  gem: { readonly about: string; readonly skill?: string },
  phase: Parameters<typeof stageOf>[0],
  t: Poe2Texts['t']
): readonly string[] =>
  plan ? notesOf(plan.notes, { kind: 'gem', ...gem }, stageOf(phase), levelWords(t)) : []

const keyOf = (kind: Poe2PlannerNote['kind'], about: string, skill = ''): string =>
  JSON.stringify([kind, about, skill])

export type AuthorNotes = (
  kind: Poe2PlannerNote['kind'],
  about: string,
  skill?: string
) => readonly string[]

/** What the author says of one gem, place or point in the stage on the screen. */
export function useAuthorNotes(): AuthorNotes {
  const plan = usePlannerPlan()
  const { shown } = usePhases()
  const { t } = useText()
  return useMemo(() => {
    const stage = stageOf(shown)
    const levels = levelWords(t)
    return (kind, about, skill) =>
      plan ? notesOf(plan.notes, { kind, about, skill }, stage, levels) : NONE
  }, [plan, shown, t])
}

/** The tips of the stage about what is not on the screen. */
export function useLooseNotes(slots: readonly ItemSlot[]): readonly string[] {
  const plan = usePlannerPlan()
  const { shown } = usePhases()
  const build = useBuild((state) => state.build)
  const selection = useBuild((state) => state.selection)
  const words = useGameWords()
  const { t } = useText()
  return useMemo(() => {
    if (!plan || !build || !selection) {
      return NONE
    }
    const seen = new Set([
      // Both sets of weapons have their place: it is one press away.
      ...([1, 2] as const).flatMap((weaponSet) =>
        slots.map((slot) => keyOf('item', fileSlot({ ...selection, weaponSet }, slot)))
      ),
      ...gemsIn(build, selection.skillSetId).flatMap(({ name, supports }) => [
        keyOf('gem', name),
        ...supports.map((support) => keyOf('gem', support, name))
      ]),
      ...(treeIn(build, selection.treeIndex)?.nodes ?? []).map((id) => keyOf('point', String(id)))
    ])
    return looseNotes(
      plan.notes,
      ({ kind, about, skill }) => seen.has(keyOf(kind, about, skill)),
      stageOf(shown),
      levelWords(t),
      (name) => words.name('gems', name)
    )
  }, [plan, build, selection, shown, slots, words, t])
}
