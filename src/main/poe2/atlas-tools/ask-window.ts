import { randomUUID } from 'node:crypto'
import type { AtlasAnswer, AtlasAsked } from '../../../shared/poe2/atlas/atlas-ipc'
import type { AtlasTool } from '../../../shared/poe2/atlas-tools/tool-names'
import type { Turn } from '../access/once-per-request'
import type { FileAnswer } from '../game-files/game-files'
import type { AtlasToolRunner } from './atlas-tools-door'

const MOST_ARGS = 40_000
const MOST_ANSWER = 20_000

type Outside = {
  readonly send: (asked: AtlasAsked) => void
  /** Null when the person has to click. */
  readonly takeTurn: (sessionId: string) => Turn | null
  /** The person's last message in the conversation. */
  readonly wordsOf: (sessionId: string) => string
  readonly asData: (lines: readonly string[]) => string
  readonly waitMs?: number
}

/** The window has the player's points, plans and spoilers, and it alone writes them: each call goes
 *  there and comes back as text. */
export function askWindow({ send, takeTurn, wordsOf, asData, waitMs = 8_000 }: Outside): {
  run: AtlasToolRunner
  answered: (id: unknown, answer: unknown) => void
} {
  const waiting = new Map<string, (answer: AtlasAnswer | null) => void>()
  return {
    answered: (id, answer) => {
      const read = typeof id === 'string' ? answerIn(answer) : null
      if (typeof id === 'string' && read) {
        waiting.get(id)?.(read)
      }
    },
    run: async (tool: AtlasTool, args, sessionId): Promise<FileAnswer> => {
      const written = JSON.stringify(args ?? {})
      if (written.length > MOST_ARGS) {
        return { text: 'That is too much at once.', ok: false }
      }
      const id = randomUUID()
      const turn = tool === 'make_atlas_route' ? takeTurn(sessionId) : null
      const answer = await new Promise<AtlasAnswer | null>((resolve) => {
        const late = setTimeout(() => resolve(null), waitMs)
        waiting.set(id, (read) => {
          clearTimeout(late)
          resolve(read)
        })
        send({
          id,
          tool,
          args: written,
          sessionId,
          words: wordsOf(sessionId),
          mayUse: turn !== null
        })
      })
      waiting.delete(id)
      // Without an answer it may have been done.
      if (answer && !answer.used) {
        turn?.giveBack()
      }
      if (!answer) {
        return {
          text: "The app's window did not answer. Nothing was changed. Say it in one short sentence.",
          ok: false
        }
      }
      return {
        text: [answer.head, answer.data ? asData([answer.data]) : ''].filter(Boolean).join('\n'),
        ok: answer.ok
      }
    }
  }
}

function answerIn(value: unknown): AtlasAnswer | null {
  if (!value || typeof value !== 'object') {
    return null
  }
  const { ok, head, data, used }: Partial<Record<keyof AtlasAnswer, unknown>> = value
  return typeof ok === 'boolean' &&
    typeof used === 'boolean' &&
    typeof head === 'string' &&
    typeof data === 'string' &&
    head.length + data.length <= MOST_ANSWER
    ? { ok, used, head, data }
    : null
}
