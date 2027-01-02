import { useMemo } from 'react'
import { atlasWithin, type AtlasTree } from '../../../../shared/poe2/atlas'
import type { LevelingPlan, LevelingStep } from '../../../../shared/poe2/leveling'
import { mustNotMiss } from '../../../../shared/poe2/windows/panel-now'
import {
  MOST_STEPS,
  type PanelReport,
  type PanelStep
} from '../../../../shared/poe2/windows/panel-report'
import type { PlayingView } from '../../../../shared/poe2/windows/playing'
import { useAtlasData, useAtlasOpen } from '../atlas/atlas-data'
import { CAMPAIGN_ASK_LEVEL, useCampaign } from '../atlas/campaign'
import { useMainAtlas } from '../atlas/main/use-main-atlas'
import { useAtlasWords } from '../atlas/use-atlas-words'
import { useText } from '../i18n/use-text'
import { stepWords } from '../improve/found-words'
import { useImprove } from '../improve/improve-store'
import { useKnown } from '../improve/use-known'
import { useLeveling } from '../leveling/leveling-store'
import { isDone } from '../leveling/road-plan'
import { lookOf } from '../leveling/StepDrawing'
import { useLive } from '../live/live-store'
import { didOf, useLevelingWords } from '../leveling/step-words'
import { hasNoPoint, stepWithoutPoint } from '../playing/step-in-playing'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { atlasNear } from './atlas-near'

/** While there is no Atlas to show. */
const NO_TREE: AtlasTree = {
  id: '',
  kind: 'main',
  name: '',
  schemaVersion: 1,
  version: '',
  source: '',
  language: 'en',
  textLanguage: 'en',
  points: 0,
  starts: [],
  bounds: { minX: 0, minY: 0, maxX: 0, maxY: 0 },
  nodes: {}
}

function useAtlasNear(): PanelReport['atlas'] {
  const atlas = useAtlasData((state) => state.atlas)
  const isOpen = useAtlasOpen()
  const spoilers = usePoe2Preferences((state) => state.spoilers)
  const words = useAtlasWords()
  const tree = useMemo(
    () =>
      (isOpen && atlas
        ? atlasWithin(atlas, spoilers).find(({ kind }) => kind === 'main')
        : undefined) ?? NO_TREE,
    [atlas, isOpen, spoilers]
  )
  const main = useMainAtlas(tree)
  return useMemo(() => atlasNear(main, words), [main, words])
}

/** Only what "What to improve" already found: nothing is worked out for this window. */
function useBetter(): PanelReport['better'] {
  const state = useImprove((improve) => improve.state)
  const about = state.status === 'ready' ? state.about : null
  const known = useKnown(about?.of ?? 'person', about?.withoutPieces === true)
  const [first] = state.status === 'ready' ? state.steps : []
  if (!first || !about) {
    return null
  }
  const { title, text, short } = stepWords(first, known, about.of, about)
  return { name: title.filter(Boolean).join(' '), line: text || short || null }
}

const LAST_LEVEL = 100
const MOST_SOON = 3

/** The level gives a point, and the plan may have a gem or a piece for it. */
function soonOf(
  view: PlayingView,
  plan: LevelingPlan | null,
  nameOf: (step: LevelingStep) => string
): PanelReport['soon'] {
  if (!view.following || view.level === null || view.level >= LAST_LEVEL) {
    return null
  }
  const level = view.level + 1
  const steps = (plan?.over.is ? [] : (plan?.acts ?? [])).flatMap((act) => act.steps)
  const names = [
    ...(view.next ? [view.next.name] : []),
    ...steps
      .filter((step) => step.level === level && step.kind !== 'points' && !isDone(step))
      .map(nameOf)
  ]
  return { level, names: names.slice(0, MOST_SOON) }
}

/** What only the window over the game shows. Mounted while it is open, and never besides. */
export function usePanelReport(view: PlayingView | null): PanelReport {
  const { t } = useText()
  const words = useLevelingWords()
  const plan = useLeveling((state) => state.plan)
  const answer = useCampaign((state) => state.answer)
  const ofGame = useLive(({ state }) => state?.character?.level ?? null)
  const atlas = useAtlasNear()
  const better = useBetter()
  const said = (step: LevelingStep | null): PanelStep | null =>
    step && {
      id: step.id,
      name: words.step(step).name,
      note: words.note(step).text,
      level: step.level,
      did: t(didOf(step)),
      isDone: isDone(step),
      look: lookOf(step)
    }
  const isEndgame = answer === 'done' || plan?.over.is === true
  const act = plan?.acts.find(({ id }) => id === (plan.backIn ?? plan.now))
  const isPlayed = view !== null && !view.example
  const level = ofGame ?? (isPlayed ? view.level : null)
  const road = isPlayed && !isEndgame ? plan : null
  return {
    isEndgame,
    asksCampaign: !isEndgame && answer === null && level !== null && level >= CAMPAIGN_ASK_LEVEL,
    hasPoint: !hasNoPoint(view, plan),
    must: road && said(mustNotMiss(road)),
    step: road && said(stepWithoutPoint(road)),
    act:
      road && act
        ? {
            name: words.act(act.id),
            now: road.next,
            steps: act.steps.slice(0, MOST_STEPS).flatMap((step) => said(step) ?? [])
          }
        : null,
    atlas: isEndgame ? atlas : null,
    better: isEndgame ? better : null,
    soon: isPlayed ? soonOf(view, plan, (step) => words.step(step).name) : null
  }
}
