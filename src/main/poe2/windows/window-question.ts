import type { GlanceAct, GlanceSnapshot, WindowsReport } from '../../../shared/poe2/windows/glance'
import {
  elsewhere,
  type QuestionOrigin,
  type QuestionPlace,
  type ShownQuestion
} from '../../../shared/poe2/windows/question'
import { POE2_WINDOWS_CHANNELS } from '../../../shared/poe2/windows/windows-state'
import { sendToTrustedUIRenderer } from '../../ipc/ui'
import { keepQuestion, readKeptQuestion } from './kept-question'
import { createQuestionDesk } from './question-desk'
import { loadSavedWindows } from './windows-store'

/** What the app last said that it shows. */
let shown: { snapshot: GlanceSnapshot; place: QuestionPlace | null } | null = null
let origin: QuestionOrigin | null = null

/** What the app was last told of the kept words: it offers to forget them, and looks for the
 *  conversation they were written in. */
type Unsent = { unsent: boolean; unsentFrom: string | null }
let told: Unsent = { unsent: false, unsentFrom: null }

let tell = { app: (): void => {}, window: (): void => {} }

export function onQuestionChange(next: typeof tell): void {
  tell = next
}

const unsentNow = (): Unsent => {
  const { text, from } = questionDesk.current()
  return { unsent: text !== '', unsentFrom: from?.chat ?? null }
}

/** For the state the app is being told. */
export function tellUnsent(): Unsent {
  told = unsentNow()
  return told
}

/** The one question typed in the second screen, which outlives it. */
export const questionDesk = createQuestionDesk({
  send: (question) => sendToTrustedUIRenderer(POE2_WINDOWS_CHANNELS.asked, question),
  keep: (question) => {
    void keepQuestion(question)
    const now = unsentNow()
    if (now.unsent !== told.unsent || now.unsentFrom !== told.unsentFrom) {
      tell.app()
    }
  },
  changed: () => tell.window(),
  shown: () => shown?.place ?? null
})

let loading: Promise<void> | null = null

/** How the person left the windows and what they had typed. Every request waits for it. */
export function loadPoe2Windows(): Promise<void> {
  loading ??= Promise.all([loadSavedWindows(), readKeptQuestion()]).then(([, kept]) =>
    questionDesk.restore(kept)
  )
  return loading
}

/** "Forget what I wrote about me" takes the unsent words too. */
export async function forgetWindowQuestion(): Promise<boolean> {
  await loadPoe2Windows()
  questionDesk.forget()
  return keepQuestion(null)
}

/** For each AI, who was signed in when the app last said, and in which sign-in. */
const signedIn = new Map<string, string>()

/** Another account or another sign-in than before, so what a question lacked may be there now. */
function noteSignIn({ place, signIns }: WindowsReport): void {
  if (!place) {
    return
  }
  const { ai, account } = place
  const now = signIns === null || account === null ? '' : `${account} ${signIns}`
  const before = signedIn.get(ai)
  signedIn.set(ai, now)
  if (now && before !== undefined && before !== now) {
    questionDesk.signedIn(ai)
  }
}

export function takeReport(report: WindowsReport | null): void {
  if (report) {
    noteSignIn(report)
  }
  shown = report && { snapshot: report.shown, place: report.place }
  origin = report?.origin ?? null
  if (report?.birth) {
    questionDesk.born(report.birth)
  }
}

/** What the small windows show; where the question came from is worked out here, not there. */
export function shownNow(): { snapshot: GlanceSnapshot | null; question: ShownQuestion } {
  const question = questionDesk.current()
  const { from: _from, ...said } = question
  return {
    snapshot: shown?.snapshot ?? null,
    question: { ...said, elsewhere: elsewhere(question, shown?.place ?? null, origin) }
  }
}

/** The person chose to go back to where the question was written. The app opens it, and only if it
 *  still can be continued. */
function openOrigin(id: string): void {
  const { id: own, from } = questionDesk.current()
  if (own === id && from) {
    sendToTrustedUIRenderer(POE2_WINDOWS_CHANNELS.openChat, from.chat)
  }
}

type QuestionAct = Extract<GlanceAct, { id: string }>

export function actOnQuestion(act: QuestionAct): void {
  if (act.name === 'draft') {
    questionDesk.write(act.id, act.text)
  } else if (act.name === 'open-origin') {
    openOrigin(act.id)
  } else {
    questionDesk.decide(act.id, act.name === 'ask-again')
  }
}
