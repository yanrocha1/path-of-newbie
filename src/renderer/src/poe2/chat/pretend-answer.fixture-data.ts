import type { AgentJournalRenderItem } from '../../../../shared/agent-session/journal/agent-session-journal-types'
import type { Poe2Language } from '../preferences/preferences-store'

/** What the AI is answering as the picture opens, and how it ends when the page is told so. */
const RUNNING = 'pretend-running'
const ASKED: Record<Poe2Language, readonly [string, string]> = {
  pt: ['E depois do anel, o que eu melhoro?', 'As **botas**: procure velocidade e vida.'],
  en: ['And after the ring, what do I improve?', 'The **boots**: look for speed and life.']
}
const ANSWER_NOW = 'pretend-answer-now'

function runningTurn(
  sessionId: string,
  asked: string,
  answer: string | null,
  startedAt: number
): AgentJournalRenderItem[] {
  const scope = { kind: 'turn', turnItemId: RUNNING } as const
  const revision = answer === null ? 1 : 2
  const isOver = answer !== null
  return [
    {
      itemId: `${sessionId}-asked`,
      revision: 1,
      sequence: 101,
      observedAt: startedAt,
      turnScope: scope,
      body: { kind: 'message', role: 'user', blocks: [{ type: 'text', text: asked }] }
    },
    {
      itemId: RUNNING,
      revision,
      sequence: 102,
      observedAt: startedAt,
      body: {
        kind: 'turn',
        turnId: RUNNING,
        state: isOver ? 'completed' : 'running',
        userItemId: `${sessionId}-asked`,
        startedAt,
        ...(isOver ? { outcome: 'success', completedAt: Date.now() } : {})
      }
    },
    ...(isOver
      ? [
          {
            itemId: `${sessionId}-answer`,
            revision: 1,
            sequence: 103,
            observedAt: Date.now(),
            turnScope: scope,
            body: {
              kind: 'message' as const,
              role: 'assistant' as const,
              blocks: [{ type: 'text' as const, text: answer }]
            }
          }
        ]
      : [])
  ]
}

/** The question at once, and its answer when the page is told `pretend-answer-now`. */
export function tellAnswer(
  language: Poe2Language,
  epoch: string,
  tell: (response: unknown) => void
): { unsubscribe: () => void } {
  const startedAt = Date.now()
  const [asked, answer] = ASKED[language]
  const batch = (words: string | null, sequence: number): void =>
    tell({
      ok: true,
      id: '1',
      _meta: { runtimeId: 'here' },
      result: {
        type: 'batch',
        sessionId: 'witch',
        fence: 1,
        batch: {
          cursor: { epoch, sequence },
          items: runningTurn('witch', asked, words, startedAt),
          removedItemIds: [],
          submissions: []
        }
      }
    })
  const finish = (): void => batch(answer, 104)
  setTimeout(() => batch(null, 102))
  addEventListener(ANSWER_NOW, finish, { once: true })
  return { unsubscribe: () => removeEventListener(ANSWER_NOW, finish) }
}

const NEXT: Record<Poe2Language, string> = {
  pt: 'Quais botas baratas servem para mim agora?',
  en: 'Which cheap boots are good for me now?'
}

/** The answer is over, and the AI's program suggests what the person may send next. */
export function tellSuggestion(
  text: string | undefined,
  language: Poe2Language,
  epoch: string,
  tell: (response: unknown) => void
): { unsubscribe: () => void } {
  setTimeout(() =>
    tell({
      ok: true,
      id: '1',
      _meta: { runtimeId: 'here' },
      result: {
        type: 'batch',
        sessionId: 'witch',
        fence: 1,
        batch: { cursor: { epoch, sequence: 100 }, items: [], removedItemIds: [], submissions: [] },
        promptSuggestion: { id: 'pretend-next', text: text ?? NEXT[language] }
      }
    })
  )
  return { unsubscribe: () => undefined }
}
