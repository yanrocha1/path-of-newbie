import { freeModelChoices, isFreeModel } from '../../../shared/poe2/free-models'
import type { AgentSessionModelOption } from '../../../shared/agent-session/options/model-catalog/agent-session-model-option'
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
    throw new RuleRefusal('not the name of a model', 'appValueUnknown')
  }
  if (typeof agent === 'string' && isFreeAi(agent) && !isFreeModel(model)) {
    throw new RuleRefusal('the free AI uses only free models', 'appOnlyFree')
  }
  if (agent === KEY_AGENT) {
    const payer = providerOfModel(model)
    const before = providerOfModel(current)
    if (payer === null || (before !== null && payer !== before)) {
      throw new RuleRefusal('the model belongs to another key', 'appOtherKey')
    }
  }
}

const CHATGPT = 'codex'
const SPEED_NAME = /^[A-Za-z0-9][\w.-]{0,63}$/
/** What every model runs, so no list has to say it. */
const STANDARD_SPEED = 'default'

const speedNotOffered = (why: string): RuleRefusal => new RuleRefusal(why, 'appSpeedNotOffered')

/** ChatGPT's own Fast, which has a name of its own where the others are on or off. */
export function assertSpeed(agent: unknown, speed: unknown): void {
  if (agent !== CHATGPT || typeof speed !== 'string' || !SPEED_NAME.test(speed)) {
    throw speedNotOffered('not a speed of this AI')
  }
}

const unread = (why: string): RuleRefusal => new RuleRefusal(why, 'appListUnread')

/** A program that never answers must not hold the conversation's next messages with it. */
const LIST_WAIT_MS = 8_000

type Listed = Pick<AgentSessionModelOption, 'id' | 'label' | 'resolvedModel' | 'serviceTiers'>
export type ListedOption = 'model' | 'serviceTier'

/** Only what the app itself lists for the AI of this conversation, now. */
export async function assertOffered(
  sessionId: string,
  key: ListedOption,
  value: string
): Promise<void> {
  if (key === 'serviceTier' && value === STANDARD_SPEED) {
    return
  }
  const host = getStructuredAgentSessionHost()
  const chat = chatOfAccess(sessionId)
  if (!host || !chat) {
    throw unread('there is no such conversation')
  }
  const offers = (listed: readonly Listed[]): boolean => {
    if (key === 'serviceTier') {
      // Of any model of the list: one picked just before may not be in the record yet.
      return listed.some(({ serviceTiers }) => serviceTiers?.some((tier) => tier.value === value))
    }
    return isFreeAi(chat.provider)
      ? freeModelChoices(
          listed.map(({ id, label }) => ({ value: id, label })),
          chat.options?.model
        ).some((choice) => choice.value === value)
      : listed.some(({ id, resolvedModel }) => id === value || resolvedModel === value)
  }
  // A row that says nothing of its speeds is not one without any.
  const tells = (listed: readonly Listed[]): boolean =>
    key === 'model'
      ? listed.length > 0
      : listed.some(({ serviceTiers }) => serviceTiers !== undefined)
  const isOffered = async (): Promise<boolean> => {
    const saved = await host.deps.modelCatalog?.read({
      agent: chat.provider,
      sessionId,
      savedOnly: true
    })
    const known = saved !== undefined && saved.origin !== 'unknown' ? saved.models : []
    if (offers(known)) {
      return true
    }
    const now = await host.readOptions(sessionId, { readsWithoutModel: true })
    if (offers(now.models)) {
      return true
    }
    if (!tells(known) && (now.modelsKnown === false || !tells(now.models))) {
      throw new Error('the list did not come')
    }
    return false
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
    throw key === 'model'
      ? notOffered('the model is not on the list of this conversation')
      : speedNotOffered('the speed is not on the list of this conversation')
  }
}
