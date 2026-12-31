import { useMemo } from 'react'
import { treeIn } from '../../../../shared/poe2/build/build-view'
import { useText, type Poe2Texts } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { pointsByStage } from '../playing/count-points'
import { pathStages } from '../../../../shared/poe2/live/said-points'
import { useTreeData } from '../tree/use-tree-data'
import { chooseSets, useBuild } from './current-build'
import { phaseShown, phasesOf, type BuildPhase } from '../../../../shared/poe2/build/phases'
import { cutAtWord } from '../../../../shared/poe2/cut-at-word'
import { withoutCampaignNames } from '../../../../shared/poe2/leveling'

const LABEL_LENGTH = 18

/** With no name of the campaign, unless the stage comes with leave to show it. */
const titleOf = ({ title, shownTitle }: Pick<BuildPhase, 'title' | 'shownTitle'>): string =>
  shownTitle ?? withoutCampaignNames(title)

const isTheEnd = ({ final, oneOfEnds }: Pick<BuildPhase, 'final' | 'oneOfEnds'>): boolean =>
  final && !oneOfEnds

export function phaseName(
  { t }: Pick<Poe2Texts, 't'>,
  phase: Pick<
    BuildPhase,
    'final' | 'oneOfEnds' | 'level' | 'byAct' | 'until' | 'title' | 'shownTitle'
  >
): string {
  if (isTheEnd(phase)) {
    return t('phaseFinal')
  }
  if (phase.level !== null && phase.until !== null && phase.until !== phase.level) {
    return t('phaseLevels', { n: phase.level, to: phase.until })
  }
  return phase.level === null || phase.byAct
    ? cutAtWord(titleOf(phase), LABEL_LENGTH, '…')
    : t('phaseLevel', { n: phase.level })
}

/** Beside the character's own level, "Lv 66" alone would look like another one. */
export function phaseSaid(text: Pick<Poe2Texts, 't'>, phase: BuildPhase): string {
  if (phase.level !== null && phase.until !== null && phase.until !== phase.level) {
    return text.t('winPhaseLevels', { n: phase.level, to: phase.until })
  }
  return !isTheEnd(phase) && phase.level !== null
    ? text.t('winPhaseLevel', { n: phase.level })
    : text.t('winPhase', { phase: phaseName(text, phase) })
}

export function usePhases(): { phases: readonly BuildPhase[]; shown: BuildPhase | null } {
  const isBuild = usePoe2Preferences((state) => state.character === 'build')
  const build = useBuild((state) => state.build)
  const selection = useBuild((state) => state.selection)
  const spoilers = usePoe2Preferences((state) => state.spoilers)
  const phases = useMemo(() => {
    const all = isBuild && build ? phasesOf(build) : []
    return spoilers ? all.map((phase) => ({ ...phase, shownTitle: phase.title })) : all
  }, [isBuild, build, spoilers])
  return { phases, shown: selection && phaseShown(phases, selection) }
}

/** All the stages of the file. Choosing one only looks at it: the character stays the same. */
export function PhaseStrip(props: {
  /** With what each stage brings, under its name. */
  detailed?: boolean
}): React.JSX.Element | null {
  const text = useText()
  const { phases, shown } = usePhases()
  const build = useBuild((state) => state.build)
  const shownTree = build && treeIn(build, build.sets.activeTreeIndex)
  const data = useTreeData((props.detailed && shownTree?.treeVersion) || null)
  const counts = useMemo(
    () => (build && data ? pointsByStage(data, pathStages(build, phases)) : []),
    [build, data, phases]
  )
  if (phases.length === 0) {
    return null
  }
  const brings = ({ selection }: BuildPhase, at: number): string => {
    // Its line is kept while the tree is read, or everything under it would move.
    if (data === undefined) {
      return '\u00a0'
    }
    const tree = build && treeIn(build, selection.treeIndex)
    if (!tree || data?.version !== tree.treeVersion) {
      return ''
    }
    const n = counts[at] ?? 0
    return text.t(n === 1 ? 'pointCountOne' : 'pointCount', { n })
  }
  return (
    <div
      className={props.detailed ? 'phases detailed' : 'phases'}
      role="group"
      aria-label={text.t('phases')}
    >
      {phases.map((phase, at) => (
        <button
          key={phase.key}
          type="button"
          aria-pressed={phase === shown}
          title={phase.until === null ? titleOf(phase) : phaseSaid(text, phase)}
          onClick={() => chooseSets(phase.selection)}
        >
          {props.detailed ? (
            <span>
              <b>{phaseName(text, phase)}</b>
              <small>{brings(phase, at)}</small>
            </span>
          ) : (
            phaseName(text, phase)
          )}
        </button>
      ))}
    </div>
  )
}
