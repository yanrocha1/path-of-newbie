import { randomUUID } from 'node:crypto'
import { accessTitle, type AccessKind } from '../../../shared/poe2/access-asked'
import type { AcpStructuredPrompts } from '../../acp/requests/acp-structured-prompts'
import type { AcpStructuredChild } from '../../acp/session/children/acp-structured-child'

type Session = () => AcpStructuredChild | null
type Way = { session: Session; prompts: Pick<AcpStructuredPrompts, 'handle'> }

const ways = new Set<Way>()

/** Each conversation's own cards, told once when its program opens. */
export function knowCardsOf(session: Session, prompts: Way['prompts']): void {
  for (const way of ways) {
    if (way.session()?.ended) {
      ways.delete(way)
    }
  }
  ways.add({ session, prompts })
}

const ALLOW = 'allow'
/** Longer, and the card says how much of it is not shown. */
const MOST_SHOWN = 20_000

const details = new Map<string, string>()

/** What the card shows under its title, for a request of the app's own; null for the program's. */
export const detailOfAsked = (toolCallId: string): string | null => details.get(toolCallId) ?? null

const lines = (mark: string, text: string): string =>
  text.replace(/^/gm, `${mark} `).replaceAll('\r', '')

/** The change as the other AIs' cards show it: what goes out and what comes in. */
export function changeShown(old: string, next: string): string {
  const all = [...(old ? [lines('-', old)] : []), ...(next ? [lines('+', next)] : [])].join('\n')
  return all.length > MOST_SHOWN
    ? `${all.slice(0, MOST_SHOWN)}\n(+${all.length - MOST_SHOWN})`
    : all
}

/** Puts the app's usual card in the conversation. Only a click on "allow" is a yes: with nobody to
 *  answer, or after Stop, it is a no. */
export async function askPerson(
  sessionId: string,
  asked: { kind: AccessKind; target: string; from?: string; change?: string },
  signal: AbortSignal
): Promise<boolean> {
  const way = [...ways].findLast((each) => {
    const child = each.session()
    return child?.sessionId === sessionId && !child.ended
  })
  const child = way?.session() ?? null
  if (!way || !child?.lane || !child.turns?.acceptsRequests) {
    return false
  }
  const id = `poe2-${randomUUID()}`
  if (asked.change) {
    details.set(id, asked.change)
  }
  const reply: unknown = await way.prompts
    .handle(
      'session/request_permission',
      {
        sessionId: child.lane.translator.providerSessionId,
        toolCall: { toolCallId: id, title: accessTitle(asked.kind, asked.target, asked.from) },
        options: [
          { optionId: ALLOW, kind: 'allow_once', name: 'Allow' },
          { optionId: 'deny', kind: 'reject_once', name: 'Deny' }
        ]
      },
      { id, signal }
    )
    .finally(() => details.delete(id))
  const outcome: { outcome?: unknown; optionId?: unknown } = Object(Object(reply).outcome)
  return outcome.outcome === 'selected' && outcome.optionId === ALLOW
}
