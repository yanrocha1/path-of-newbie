import { RequestPermissionResponseSchema } from '../generated/acp-protocol.generated'
import type { AcpPermissionHandler } from '../protocol/acp-permission-requests'
import type { AcpLaunchSpec } from '../launch/acp-launch-contract'
import { opencodeHelperAnswer } from '../../poe2/ai/opencode'
import { answerAntigravity } from '../../poe2/antigravity/answers'
import { watchOf } from '../../poe2/antigravity/watch'
import { knowCardsOf } from '../../poe2/pc-tools/ask-person'
import * as childState from '../session/children/acp-structured-child'
import type { AcpStructuredPrompts } from './acp-structured-prompts'

/** A chat's permission answers: none while nobody can answer, Orca's own in full access, else the person's. */
export function acpStructuredPermissionHandler(
  session: () => childState.AcpStructuredChild | null,
  _spec: AcpLaunchSpec,
  prompts: AcpStructuredPrompts
): AcpPermissionHandler {
  // poe2: what the app itself does for the AI asks through these same cards.
  knowCardsOf(session, prompts)
  return (request, context) => {
    const child = session()
    if (!childState.isAcpReadySession(child) || !child.turns?.acceptsRequests) {
      // Nobody can answer during Stop, a steer or teardown.
      return { outcome: { outcome: 'cancelled' } }
    }
    const askPerson = (asked: typeof request) =>
      prompts
        .handle('session/request_permission', asked, context)
        .then((reply) => RequestPermissionResponseSchema.parse(reply))
    // poe2: the shield answers first, and the person only what it leaves to them.
    if (child.spec.agent === 'antigravity') {
      return answerAntigravity({
        sessionId: child.sessionId,
        request,
        cwd: child.cwd,
        watch: watchOf(child.connection),
        askPerson
      })
    }
    // poe2: refuse unconditionally before any full-access auto-approval can ever grant permission.
    if (!child.spec.dialect.request?.('session/request_permission', request)) {
      return opencodeHelperAnswer(request)
    }
    return askPerson(request)
  }
}
