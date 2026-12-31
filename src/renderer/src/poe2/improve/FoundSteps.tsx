import { useState } from 'react'
import type { ImproveBuy, ImproveState, ImproveStep } from '../../../../shared/poe2/improve'
import { placeOf } from '../../../../shared/poe2/live/worn-place'
import { TREE_NOW } from '../../../../shared/poe2/live/way-ahead'
import type { SwapCard as Card } from '../../../../shared/poe2/swap'
import { useAiCanAnswer } from '../atlas/ask-ai'
import { openTrade } from '../browser/open-trade'
import { useGearView } from '../build/gear-view'
import { useGoalItems } from '../build/goal-items'
import { useOwnItems } from '../build/own-items'
import type { ShownItem } from '../build/shown-item'
import { askInConversation } from '../chat/ask-in-conversation'
import { goToChecked } from '../check-up/go-to-checked'
import { useGameWords } from '../game-tip/use-game-words'
import { useText } from '../i18n/use-text'
import { FeelNotice } from '../plan/PlanNotes'
import { acceptStep, undoStep, useFollowedPlan, usePlans } from '../plan/plan-store'
import { STOP_TEXT } from '../plan/plan-words'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { ELEMENT, gainWords, lookLines, RESISTANCE } from '../shopping/improve-words'
import { figureOf, linesOf } from '../shopping/piece-look'
import { Gain, Showcase, SideTable } from '../shopping/Showcase'
import { useDialog } from '../shell/dialog'
import { SwapCard } from '../swap/SwapCard'
import { REFUSAL_TEXT } from '../swap/swap-words'
import { Button } from '../system/Button'
import { Change } from '../system/Numbers'
import { ListRow } from '../system/Rows'
import { pointName } from '../tree/tree-words'
import { shownNumbers } from '../build/calculated'
import { useOwnMeasuring } from '../live/own-numbers-store'
import { useTreeData } from '../tree/use-tree-data'
import { aboutWords, cardLines, stepWords, type Known, type StepWords } from './found-words'
import { findImprovements, lookAgain, stopImproving } from './improve-store'

const LOOKING = {
  broken: 'foundLookingBroken',
  free: 'foundLookingFree',
  pieces: 'foundLookingPieces'
} as const

/** What the steps are said with, and the piece worn in each place. */
function useKnown(of: 'person' | 'build'): Known & {
  pieceIn: (slot: string) => ShownItem | null
  own: ReturnType<typeof shownNumbers>
  of: 'person' | 'build'
  /** Over the numbers of before. */
  now: string
} {
  const texts = useText()
  const words = useGameWords()
  const language = usePoe2Preferences((state) => state.language)
  const { weaponSet } = useGearView()
  const ownIn = useOwnItems(weaponSet)
  const goalIn = useGoalItems({ weaponSet })
  const tree = useTreeData(TREE_NOW)
  const { numbers } = useOwnMeasuring(of === 'person')
  const pieceIn = (slot: string): ShownItem | null => {
    const place = placeOf(slot)
    return place ? (of === 'person' ? ownIn : goalIn)(place) : null
  }
  return {
    texts,
    words,
    pieceIn,
    of,
    now: texts.t(of === 'person' ? 'improveLookNow' : 'foundInBuild'),
    own: of === 'person' && numbers?.status === 'calculated' ? shownNumbers(numbers.stats) : {},
    kindIn: (slot) => pieceIn(slot)?.kind ?? null,
    pointName: (id) => {
      const node = tree?.nodes[String(id)]
      // A small attribute point has no name of its own.
      return node && node.name !== 'Attribute' ? pointName(node, words) : null
    },
    list: (names) => new Intl.ListFormat(language).format(names)
  }
}

/** What to look for on the site, beside the worn piece, and the one way to it. */
function Buying(props: {
  buy: ImproveBuy
  known: ReturnType<typeof useKnown>
  /** A table above already says what is short. */
  isShort: boolean
}): React.JSX.Element {
  const { buy, known, isShort } = props
  const { texts, words, list, pieceIn, own, now } = known
  const { t } = texts
  const worn = pieceIn(buy.slot)
  const wishes = buy.wishes.map(({ lines, instead, better }) => ({
    lines: words.lines(lines),
    instead: instead === null ? null : (words.lines([instead])[0] ?? null),
    better
  }))
  const [first] = buy.wishes
  return (
    <>
      {first && !isShort ? <Gain of={gainWords(first.gain, texts, words, own, list)} /> : null}
      <SideTable
        title={t('improveLook')}
        heads={[now, t('improveLookFor')]}
        lines={lookLines(wishes, worn ? linesOf(worn) : [], texts).map(
          ({ name, now, wanted, goes }) => ({
            name,
            now,
            after: wanted,
            ...(goes && { goes })
          })
        )}
      />
      {first ? null : <p className="im-old">{t('foundUnmeasured')}</p>}
      <div className="im-acts">
        <Button kind="main" onClick={() => void openTrade(buy.search)}>
          {t('foundSearch')}
        </Button>
        <small>{t('improvePriceSite')}</small>
      </div>
    </>
  )
}

/** One of the plan of small steps: accepted in the build and given back, in order. */
function Accepting(props: {
  step: ImproveStep & { kind: 'plan' }
  /** Among all the steps on the screen, the one that comes before in the plan. */
  before: { at: number; show: () => void } | null
}): React.JSX.Element {
  const { step, before } = props
  const { t } = useText()
  const { open } = useDialog()
  useFollowedPlan(step.plan, true)
  const plan = usePlans((all) => all[step.plan])
  const busy = plan?.busy ?? null
  const state = plan?.state?.status === 'ready' ? plan.state : null
  const taken = state?.taken ?? 0
  const isLast = step.step === taken
  const decide = (act: typeof acceptStep) => (): void =>
    void act(step.plan, step.step).then(lookAgain)
  const showAll = (card: Card): void =>
    open({
      title: t('foundChanges'),
      body: (
        <div className="poe2-swap">
          <SwapCard card={card} choosing={false} names={ELEMENT} worseNames={RESISTANCE} />
        </div>
      )
    })
  return (
    <>
      <FeelNotice card={step.card} />
      <div className="im-acts">
        {step.done ? (
          isLast && state?.canUndo ? (
            <Button waiting={busy === 'undoing'} onClick={decide(undoStep)}>
              {t('foundUndo')}
            </Button>
          ) : null
        ) : before && step.step > taken + 1 ? (
          <Button onClick={before.show}>{t('foundBefore', { n: before.at })}</Button>
        ) : (
          <Button kind="main" waiting={busy === 'accepting'} onClick={decide(acceptStep)}>
            {t('foundAccept')}
          </Button>
        )}
        <Button kind="word" onClick={() => showAll(step.card)}>
          {t('foundAll')}
        </Button>
        <small data-below>{t('foundOnlyHere')}</small>
      </div>
      {plan?.problem ? (
        <p className="im-old" role="status">
          {t(REFUSAL_TEXT[plan.problem])}
        </p>
      ) : null}
    </>
  )
}

function Body(props: {
  step: ImproveStep
  known: ReturnType<typeof useKnown>
  before: { at: number; show: () => void } | null
}): React.JSX.Element {
  const { step, known, before } = props
  const { texts, now: today, of } = known
  const { t } = texts
  if (step.kind === 'plan') {
    return (
      <>
        <SideTable
          title={t('foundChanges')}
          heads={[today, t('after')]}
          lines={cardLines(step.card, texts)}
        />
        <Accepting key={`${step.plan}/${step.step}`} step={step} before={before} />
      </>
    )
  }
  if (step.kind === 'point' || step.kind === 'socket') {
    const { point } = step
    return (
      <div className="im-acts">
        <Button kind="main" onClick={() => goToChecked({ targets: ['tree'], point })}>
          {t('foundOnTree')}
        </Button>
      </div>
    )
  }
  return (
    <>
      {step.kind === 'resistance' ? (
        <SideTable
          title={t(of === 'person' ? 'foundYourResistance' : 'foundBuildResistance')}
          heads={[today, t('foundLimit')]}
          lines={step.low.map(({ element, now, cap }) => ({
            name: t(ELEMENT[element]),
            now: `${now}%`,
            after: `${cap}%`
          }))}
        />
      ) : null}
      <Buying buy={step.buy} known={known} isShort={step.kind === 'resistance'} />
    </>
  )
}

/** Steps of another level are never shown as those of now. */
function oldWords(
  state: ImproveState & { status: 'ready' | 'working' },
  { t }: Known['texts']
): string | null {
  const { about, levelNow } = state
  const was = about?.level ?? null
  return levelNow === undefined
    ? null
    : was === null || levelNow === null
      ? t('foundOldAny')
      : t('foundOld', { was, now: levelNow })
}

/** The answer without a step to show, in one sentence. */
function sayNone(
  state: ImproveState & { status: 'ready' }
):
  | readonly ['foundRight', 'foundRightText']
  | readonly ['foundNothing', 'foundNothingText']
  | readonly ['foundStoppedEmpty', 'foundStoppedEmptyText'] {
  const { stopped, about } = state
  return stopped
    ? ['foundStoppedEmpty', 'foundStoppedEmptyText']
    : about.lacks || about.missed || about.unsure.length > 0 || about.unknownDamage
      ? ['foundNothing', 'foundNothingText']
      : ['foundRight', 'foundRightText']
}

/** What the tab says after "O que eu melhoro?": one step at a time, the first one first. */
export function FoundSteps(props: {
  state: ImproveState
  menu: React.ReactNode
}): React.JSX.Element {
  const { state, menu } = props
  const [picked, setPicked] = useState<number | null>(null)
  const canAsk = useAiCanAnswer()
  const about = 'about' in state ? state.about : null
  const known = useKnown(about?.of ?? 'person')
  const { t } = known.texts
  const steps = 'steps' in state ? state.steps : []
  const isWorking = state.status === 'working'
  const old = 'levelNow' in state ? oldWords(state, known.texts) : null
  const stop = isWorking ? (
    <Button onClick={() => void stopImproving()}>{t('foundStop')}</Button>
  ) : (
    <Button onClick={findImprovements}>{t('foundAgain')}</Button>
  )
  const notes = [
    isWorking ? t(LOOKING[state.stage]) : null,
    state.status === 'ready' && state.stopped && steps.length > 0 ? t('foundStopped') : null,
    ...(about ? aboutWords(about, known) : [])
  ].filter((note) => note !== null)
  const note = notes.join(' ')

  if (state.status === 'none') {
    return (
      <Showcase title={t('foundAsk')} text={t('foundNoneText')} menu={menu}>
        <div className="im-acts">
          <Button kind="main" onClick={findImprovements}>
            {t('foundLook')}
          </Button>
        </div>
      </Showcase>
    )
  }

  // By itself it shows the first one still to do, and what the person picks stays.
  const next = steps.findIndex(({ done }) => !done)
  const at = picked !== null && picked < steps.length ? picked : Math.max(0, next)
  const step = steps[at]
  if (!step) {
    const [title, text] =
      state.status === 'ready' && old
        ? [t('foundOldTitle'), old]
        : state.status === 'ready'
          ? sayNone(state).map((key) => t(key))
          : state.status === 'failed'
            ? [t('foundFailed'), t(STOP_TEXT[state.reason])]
            : state.status === 'changed'
              ? [t('foundChanged'), t('foundChangedText')]
              : [t('foundLooking'), t('foundLookingText')]
    return (
      <Showcase title={title ?? ''} text={text} note={note} menu={menu}>
        {isWorking ? <p className="im-old">{t('foundWorks')}</p> : null}
        <div className="im-acts">{stop}</div>
      </Showcase>
    )
  }
  const words = (one: ImproveStep): StepWords =>
    stepWords(one, known, known.of, about?.level ?? null)
  const { title, text } = words(step)
  const slot = 'buy' in step ? step.buy.slot : null
  const place = slot ? placeOf(slot) : undefined
  const piece = slot ? known.pieceIn(slot) : null
  const beforeAt =
    step.kind === 'plan'
      ? steps.findIndex(
          (one) => one.kind === 'plan' && one.plan === step.plan && one.step === step.step - 1
        )
      : -1
  const [look] =
    step.kind === 'piece' && piece
      ? lookLines(
          step.buy.wishes.map((wish) => ({ ...wish, lines: known.words.lines(wish.lines) })),
          linesOf(piece),
          known.texts
        )
      : []
  const why =
    look && piece && step.kind === 'piece'
      ? t(step.buy.wishes[0]?.better ? 'improveHasLittle' : 'improveHasNot', {
          piece: piece.name ?? piece.slotName,
          what: look.said
        })
      : text
  const others = steps.length > 1 || isWorking
  const said = (one: ImproveStep): string => {
    const { short } = words(one)
    const [first] = 'buy' in one ? one.buy.wishes : []
    return one.kind === 'piece' && first
      ? gainWords(first.gain, known.texts, known.words, {}, known.list).short
      : short
  }
  return (
    <Showcase
      above={t('foundStep', { n: at + 1 })}
      title={title[0]}
      ember={title[1]}
      text={why}
      figure={piece && place ? { drawing: figureOf(place, piece), kind: piece.kind } : undefined}
      menu={menu}
      note={note}
      picked={picked === null ? null : String(picked)}
      rest={
        others
          ? {
              title: t('foundOthers'),
              rows: steps.flatMap((one, index) =>
                one === step
                  ? []
                  : [
                      <ListRow
                        key={index}
                        title={words(one).title.join(' ')}
                        text={words(one).cost}
                        order={index + 1}
                        aside={
                          one.done ? (
                            <b>{t('foundDone')}</b>
                          ) : (
                            <Change
                              turn={one.kind === 'plan' || one.kind === 'piece' ? 'better' : 'same'}
                            >
                              {said(one)}
                            </Change>
                          )
                        }
                        onPress={() => setPicked(index)}
                      />
                    ]
              )
            }
          : undefined
      }
    >
      {old ? (
        <div className="im-acts im-of-before" role="status">
          <p>{old}</p>
          {isWorking ? null : stop}
        </div>
      ) : null}
      <Body
        step={step}
        known={known}
        before={beforeAt === -1 ? null : { at: beforeAt + 1, show: () => setPicked(beforeAt) }}
      />
      <div className="im-acts">
        {old && !isWorking ? null : stop}
        {canAsk ? (
          <Button
            kind="word"
            symbol="chat"
            onClick={() => askInConversation(t('foundAskAiText', { step: title.join(' ').trim() }))}
          >
            {t('foundAskAi')}
          </Button>
        ) : null}
      </div>
    </Showcase>
  )
}
