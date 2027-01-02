import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import type { GlanceSnapshot, WindowsReport } from '../../../../shared/poe2/windows/glance'
import type { PanelReport } from '../../../../shared/poe2/windows/panel-report'
import type { PlayingView } from '../../../../shared/poe2/windows/playing'
import type { AskedQuestion, SentQuestion } from '../../../../shared/poe2/windows/question'
import type { QuestionNews } from '../../../../shared/poe2/windows/windows-state'
import { stillAnswersTo } from '../accounts/accounts-store'
import { aiById, isAiId } from '../ai/ai-registry'
import { useAgent } from '../agent/use-agent'
import { useFollowed } from '../build/followed-build'
import { phaseName, usePhases } from '../build/PhaseStrip'
import { useText } from '../i18n/use-text'
import { usePanelReport } from '../panel/use-panel-report'
import { usePlaying } from '../playing/use-playing'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { splitNextStep } from './next-step'
import { useQuestionPlace } from './question-place'
import { askShownChat, useShownChat } from './shown-chat'
import { useWaitingCard } from './waiting-card'
import { changeWindows, useWindows, watchWindows } from './windows-store'

/** Fast enough to read along, and few enough messages to cost nothing. */
const WHILE_ANSWERING_MS = 250

/** Without one written by the AI: the card that waits, else the next stage of the build. */
function useOwnNextStep(sessionId: string | null): string | null {
  const text = useText()
  const waiting = useWaitingCard(sessionId)
  const { phases, shown } = usePhases()
  if (waiting) {
    return waiting
  }
  const next = shown && phases[phases.indexOf(shown) + 1]
  return next ? text.t('winNextPhase', { phase: phaseName(text, next) }) : null
}

const UPDATED_MS = 12_000

/** Over the game there is no need to come back to the app to read it. */
function useJustUpdated(): boolean {
  const at = useFollowed(({ updated }) => updated?.at ?? 0)
  const [seen, setSeen] = useState(0)
  useEffect(() => {
    const timer = setTimeout(() => setSeen(at), Math.max(0, at + UPDATED_MS - Date.now()))
    return () => clearTimeout(timer)
  }, [at])
  return at > seen
}

const tellOf =
  ({ id }: AskedQuestion) =>
  (news: QuestionNews): void =>
    void window.api.poe2Windows.answerQuestion(id, news)

/** What only the panel shows; closed, nothing of it is worked out. */
function PanelFeed(props: {
  view: PlayingView | null
  onReport: (report: PanelReport | null) => void
}): null {
  const packed = JSON.stringify(usePanelReport(props.view))
  const tell = useEffectEvent(props.onReport)
  useEffect(() => tell(JSON.parse(packed) as PanelReport), [packed])
  useEffect(() => () => tell(null), [])
  return null
}

function Feed(): React.JSX.Element | null {
  const language = usePoe2Preferences((state) => state.language)
  const agent = useAgent()
  const { view: playing, act } = usePlaying()
  const shown = useShownChat()
  const ownStep = useOwnNextStep(shown.id)
  const where = useQuestionPlace(shown.id)
  const mustChoose = useFollowed(({ state }) => Boolean(state?.news?.ask))
  const updated = useJustUpdated()
  const { answer, status } = shown
  const answering = status === 'answering'
  // While it is being written, a line may still become something else.
  const written = useMemo(
    () => (answer && !answering ? splitNextStep(answer) : null),
    [answer, answering]
  )

  const panelShown = useWindows(({ state }) => state?.panelShown === true)
  const [panel, setPanel] = useState<PanelReport | null>(null)

  const snapshot: GlanceSnapshot = {
    panel,
    language,
    agent: { name: agent.name, face: agent.face },
    playing,
    // An answer that is only its next step stays whole.
    chat: { ...shown, answer: written?.rest || answer },
    nextStep: written?.step ?? ownStep,
    build: !playing || playing.example ? null : mustChoose ? 'choose' : updated ? 'updated' : null
  }
  const report: WindowsReport = { shown: snapshot, ...where }
  const packed = JSON.stringify(report)

  const sentAt = useRef(0)
  useEffect(() => {
    const send = (): void => {
      sentAt.current = Date.now()
      window.api.poe2Windows
        .publish(JSON.parse(packed) as WindowsReport)
        .catch((error: unknown) => console.error('[poe2] the windows were not told', error))
    }
    // The end of an answer never waits: behind the game, this window's timers run late.
    const wait = answering ? sentAt.current + WHILE_ANSWERING_MS - Date.now() : 0
    if (wait <= 0) {
      send()
      return
    }
    const timer = setTimeout(send, wait)
    return () => clearTimeout(timer)
  }, [packed, answering])

  const answerQuestion = useEffectEvent(async (question: AskedQuestion) => {
    const tell = tellOf(question)
    await askShownChat(question, status, tell).catch((error: unknown) => {
      console.error('[poe2] it is not known what became of the question', error)
      tell('unsure')
    })
  })
  useEffect(() => {
    const take = async (question: SentQuestion): Promise<void> => {
      const { ai, account } = question
      if (isAiId(ai) && (await stillAnswersTo(aiById(ai), account))) {
        await answerQuestion(question)
      } else {
        tellOf(question)('other-chat')
      }
    }
    return window.api.poe2Windows.onAsked((question) => void take(question))
  }, [])
  const press = useEffectEvent(act)
  useEffect(() => window.api.poe2Windows.onPlaying((asked) => press(asked)), [])
  return panelShown ? <PanelFeed view={playing} onReport={setPanel} /> : null
}

/** Feeds the second screen and the panel over the game. With all closed it only listens. */
export function WindowsFeed(): React.JSX.Element | null {
  const someOpen = useWindows(({ state }) =>
    Boolean(state?.secondOpen || state?.panelShown)
  )
  const language = usePoe2Preferences((state) => state.language)
  useEffect(() => watchWindows(), [])
  // The answer over the game shows with neither of them open, so nothing else tells it.
  useEffect(() => void changeWindows({ name: 'language', value: language }), [language])
  return someOpen ? <Feed /> : null
}
