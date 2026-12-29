import { freeModelChoices, isFreeModel } from '../../../shared/poe2/free-models'
import { providerOfModel } from '../../../shared/poe2/api-keys/providers'
import { getStructuredAgentSessionHost } from '../../native-chat/agent-session-wire/host/structured-agent-session-registry'
import { KEY_AGENT } from '../api-keys/key-agent'
import { chatOfAccess, isFreeAi } from './ai-access'
import { RuleRefusal } from './rule-refusal'

const notOffered = (why: string): RuleRefusal => new RuleRefusal(why, 'appModelNotOffered')

/** A name as the lists write it: never empty, never something a program would read as an option. */
const MODEL_NAME = /^[A-Za-z0-9][\w.:/@+~-]{0,199}(?:\[1m\])?$/

/** The free AI stays free, and a key pays only for the models of its own company. */
export function assertModelAccess(agent: unknown, model: unknown, current?: string): void {
  if (typeof model !== 'string' || !MODEL_NAME.test(model)) {
    throw notOffered('not the name of a model')
  }
  if (typeof agent === 'string' && isFreeAi(agent) && !isFreeModel(model)) {
    throw notOffered('the free AI uses only free models')
  }
  if (agent === KEY_AGENT) {
    const payer = providerOfModel(model)
    const before = providerOfModel(current)
    if (payer === null || (before !== null && payer !== before)) {
      throw notOffered('the model belongs to another key')
    }
  }
}

const unread = (why: string): RuleRefusal => new RuleRefusal(why, 'appListUnread')

/** A program that never answers must not hold the conversation's next messages with it. */
const LIST_WAIT_MS = 8_000

/** Only what the app itself lists for the AI of this conversation, now. */
export async function assertOfferedModel(sessionId: string, model: string): Promise<void> {
  const host = getStructuredAgentSessionHost()
  const chat = chatOfAccess(sessionId)
  if (!host || !chat) {
    throw unread('there is no such conversation')
  }
  const offers = (
    listed: readonly { id: string; label: string; resolvedModel?: string | null }[]
  ) =>
    isFreeAi(chat.provider)
      ? freeModelChoices(
          listed.map(({ id, label }) => ({ value: id, label })),
          chat.options?.model
        ).some(({ value }) => value === model)
      : listed.some(({ id, resolvedModel }) => id === model || resolvedModel === model)
  const isOffered = async (): Promise<boolean> => {
    const saved = await host.deps.modelCatalog?.read({
      agent: chat.provider,
      sessionId,
      savedOnly: true
    })
    return (
      (saved !== undefined && saved.origin !== 'unknown' && offers(saved.models)) ||
      offers((await host.readOptions(sessionId, { readsWithoutModel: true })).models)
    )
  }
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error('late')), LIST_WAIT_MS)
  })
  const isListed = await Promise.race([isOffered(), late])
    .catch(() => {
      throw unread('the models of this conversation could not be read')
    })
    .finally(() => clearTimeout(timer))
  if (!isListed) {
    throw notOffered('the model is not on the list of this conversation')
  }
}
