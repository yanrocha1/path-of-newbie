import { accessTitle } from '../../../shared/poe2/access-asked'
import type {
  RequestPermissionRequest,
  RequestPermissionResponse
} from '../../acp/generated/acp-protocol.generated'
import { decideForChat } from '../access/ai-access'
import type { AccessRequest } from '../access/decide'
import { mayOpenAttachment } from '../attachments/attachments-door'
import { opencodeHelperAnswer } from '../ai/opencode'
import { antigravityAsked, type AntigravityAsked, type AntigravityCall } from './asked'
import type { AntigravityWatch } from './watch'

type Asked = Pick<RequestPermissionRequest, 'options' | 'toolCall'>

const refuse = (request: Asked): RequestPermissionResponse => opencodeHelperAnswer(request)

/** Once, never "always": that one would be kept by the program, outside the app's rule. */
function allow(request: Asked): RequestPermissionResponse {
  const once = request.options.find(({ kind }) => kind === 'allow_once')
  return once
    ? { outcome: { outcome: 'selected', optionId: once.optionId } }
    : { outcome: { outcome: 'cancelled' } }
}

/** What came with the call before the request completes what the request says, never replaces it. */
const joined = (request: Asked, before: AntigravityCall | undefined): AntigravityCall => ({
  name: request.toolCall.name ?? before?.name,
  kind: request.toolCall.kind ?? before?.kind,
  rawInput: request.toolCall.rawInput ?? before?.rawInput,
  locations: request.toolCall.locations ?? before?.locations
})

/** A question to the person comes as a request of its own kind; a tool dressed as one is a tool. */
const isQuestion = (request: Asked, asked: AntigravityAsked): boolean =>
  asked.is === 'question' ||
  (asked.is === 'unknown' &&
    request.toolCall.toolCallId.startsWith('interaction_') &&
    !request.toolCall.name &&
    !request.toolCall.kind &&
    request.toolCall.rawInput == null)

const target = (request: AccessRequest): string => {
  switch (request.kind) {
    case 'run':
      return request.command
    case 'web':
      return request.url
    case 'harmless':
      return ''
    default:
      return request.paths.join('\n')
  }
}

/** The card names what the app judged, not what the model wrote about it. */
function onCard(
  request: Asked,
  asked: Extract<AntigravityAsked, { is: 'asked' }>,
  cwd: string
): Asked {
  const { request: wanted, change } = asked
  const kind = wanted.kind === 'harmless' ? 'other' : wanted.kind
  const from = wanted.kind === 'run' && wanted.from !== cwd ? wanted.from : undefined
  return {
    ...request,
    toolCall: {
      ...request.toolCall,
      title: accessTitle(kind, target(wanted), from),
      _meta: { ...request.toolCall._meta, [JUDGED]: { change } }
    }
  }
}
/** Marks a request the app already judged and worded, for the card to take it as it is. */
export const JUDGED = 'poe2.judged'

/** The app's rule answers everything Antigravity asks; the person, what the rule leaves to them. */
export async function answerAntigravity(input: {
  sessionId: string
  request: RequestPermissionRequest
  cwd: string
  watch: AntigravityWatch | undefined
  askPerson: (request: RequestPermissionRequest) => Promise<RequestPermissionResponse>
}): Promise<RequestPermissionResponse> {
  const { sessionId, request, cwd, watch, askPerson } = input
  const id = request.toolCall.toolCallId
  // Without the watch nobody would see what runs unasked.
  if (!watch) {
    return refuse(request)
  }
  const call = joined(request, watch.callOf(id))
  const asked = antigravityAsked(call, cwd)
  if (isQuestion(request, asked)) {
    watch.answered(id, call, 'allowed')
    return askPerson(request)
  }
  watch.asking(id, call)
  const done = (response: RequestPermissionResponse): RequestPermissionResponse => {
    const { outcome } = response
    const chosen =
      outcome.outcome === 'selected' &&
      request.options.find(({ optionId }) => optionId === outcome.optionId)?.kind
    watch.answered(id, call, chosen === 'allow_once' ? 'allowed' : 'refused')
    return response
  }
  if (asked.is === 'own') {
    return done(allow(request))
  }
  if (asked.is !== 'asked') {
    // Only the shape: what the call carries is the person's.
    console.warn(
      `[poe2] Antigravity asked for something the app does not have: ${call.name ?? 'no name'} (${call.kind ?? 'no kind'})`
    )
    return done(refuse(request))
  }
  const wanted = asked.request
  if (
    wanted.kind === 'read' &&
    wanted.paths.length > 0 &&
    (await Promise.all(wanted.paths.map((path) => mayOpenAttachment(sessionId, path)))).every(
      Boolean
    )
  ) {
    return done(allow(request))
  }
  const answer = decideForChat(sessionId, wanted)
  switch (answer.does) {
    case 'allow':
      return done(allow(request))
    case 'deny':
      return done(refuse(request))
    case 'ask':
      return done(await askPerson({ ...request, ...onCard(request, asked, cwd) }))
  }
}
