import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { hasSpare, type LevelingPlan, type LevelingStep } from '../../../../shared/poe2/leveling'
import type { PlayingAct } from '../../../../shared/poe2/windows/playing-acts'
import type { PlayingView } from '../../../../shared/poe2/windows/playing'
import { readRoad, type PlayingRoad } from '../../../../shared/poe2/windows/playing-road'
import { useText } from '../i18n/use-text'
import { answerCampaign } from '../atlas/campaign'
import { markStep, useLeveling } from '../leveling/leveling-store'
import { showPlaceOf } from '../leveling/shown-places'
import { stepOf } from '../leveling/road-plan'
import { didOf, useLevelingWords } from '../leveling/step-words'
import { isCountToAsk } from './count-to-ask'

/** Whether the character has points nobody spent. Unknown counts as yes: the tree goes on as today. So
 *  does a plan of nobody, while the app asks whose build this is: its next step is of the first act.
 *  And so does a next point already paid with one of the other set of weapons. */
export function hasPointToSpend(
  view: Pick<PlayingView, 'level'> & {
    readonly tree: { readonly count: number } | null
    readonly next?: Pick<NonNullable<PlayingView['next']>, 'sets'> | null
  },
  plan: {
    readonly level: number | null
    readonly unsaid?: number
    readonly earned: { readonly has: { readonly points: number } }
  }
): boolean {
  const { level, tree, next } = view
  return (
    level === null ||
    next?.sets?.isPaid === true ||
    plan.level === null ||
    !tree ||
    hasSpare(level, plan.earned.has.points, tree.count, plan.unsaid)
  )
}

/** Whether it is known that they have no point to spend: what comes next is then a step of the road. */
export function hasNoPoint(view: PlayingView | null, plan: LevelingPlan | null): boolean {
  const tree = view?.tree
  if (!plan || !tree || view.example) {
    return false
  }
  // Nobody the app knows plays this build yet: they have no point, and it stays unsaid that one does.
  return tree.begins === true
    ? !plan.over.is
    : view.following && !tree.elsewhere && !isCountToAsk(tree) && !hasPointToSpend(view, plan)
}

/** The next step of somebody with no point to spend: one that only asks to spend them would be of
 *  nothing they can do now. To give some back they can. */
export function stepWithoutPoint(plan: LevelingPlan): LevelingStep | null {
  const next = stepOf(plan, plan.next)
  return next?.kind === 'points' && next.back === 0 ? stepOf(plan, plan.beside ?? null) : next
}

/** The step of the campaign for the title, when there is no point to spend: never both. Null too while
 *  nobody tells the level, for the file's may be far from theirs, unless the build is still to begin. */
export function useWithRoad(view: PlayingView | null): PlayingView | null {
  const { t } = useText()
  const words = useLevelingWords()
  const plan = useLeveling((state) => state.plan)
  const step = plan && hasNoPoint(view, plan) ? stepWithoutPoint(plan) : null
  const note = step && words.note(step)
  const spare = plan && stepOf(plan, plan.spare ?? null)
  const packed =
    step &&
    JSON.stringify({
      id: step.id,
      eyebrow: `${words.act(step.act)} · ${t('levelNext')}`,
      name: words.step(step).name,
      note: note?.text ?? null,
      spare: spare && {
        id: spare.id,
        line: t('levelSpare', { name: words.step(spare).name }),
        did: t(didOf(spare))
      },
      hides: note?.hides === true,
      did: t(didOf(step))
    } satisfies PlayingRoad)
  return useMemo(() => {
    const road = packed ? readRoad(JSON.parse(packed)) : null
    return view && road ? { ...view, road } : view
  }, [view, packed])
}

/** False when it is no act of the campaign. */
export function actOnStep(asked: PlayingAct): boolean {
  if (asked.name === 'playing-step-done') {
    void markStep(asked.step, true)
  } else if (asked.name === 'playing-step-where') {
    showPlaceOf(asked.step)
  } else if (asked.name === 'playing-campaign') {
    answerCampaign(asked.answer)
  } else {
    return false
  }
  return true
}

/** The hand rested this long: nothing is taken from under it. */
const RESTED_MS = 2500
const HAND = ['pointerdown', 'pointerup', 'pointermove', 'wheel', 'keydown'] as const

/** What is shown changes only after the person stops using this part of the screen. */
export function useAfterHand<T>(room: RefObject<HTMLElement | null>, key: string, wanted: T): T {
  const [shown, setShown] = useState({ key, value: wanted })
  const last = useRef(-RESTED_MS)
  useEffect(() => {
    const box = room.current
    const note = (event: Event): void => {
      // The mouse going by is no use of the screen; a drag is.
      if (!(event instanceof PointerEvent) || event.type !== 'pointermove' || event.buttons > 0) {
        // The button that ends what is shown asks for the next one, at once.
        const letsGo = event.target instanceof Element && event.target.closest('[data-lets-go]')
        last.current = letsGo ? -RESTED_MS : performance.now()
      }
    }
    HAND.forEach((name) => box?.addEventListener(name, note, { passive: true }))
    return () => HAND.forEach((name) => box?.removeEventListener(name, note))
  }, [room])
  // oxlint-disable-next-line react-doctor/no-derived-state-effect -- It waits for the hand, which no render knows.
  useEffect(() => {
    if (key === shown.key) {
      return undefined
    }
    let timer: number | undefined
    const look = (): void => {
      const left = last.current + RESTED_MS - performance.now()
      if (left > 0) {
        timer = window.setTimeout(look, left)
      } else {
        setShown({ key, value: wanted })
      }
    }
    look()
    return () => window.clearTimeout(timer)
  }, [key, wanted, shown.key])
  return key === shown.key ? wanted : shown.value
}
