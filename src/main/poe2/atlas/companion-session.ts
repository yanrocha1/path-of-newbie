import { KEY_AGENT } from '../api-keys/key-agent'
import { messageWords } from '../../../shared/agent-session/lifecycle/stopping/agent-session-stopped-history'
import { BoundedMap } from '../../../shared/collections/bounded-map'
import { atlasDetails } from '../../../shared/poe2/atlas/atlas-told'
import { getDefaultFloatingWorkspacePath } from '../../ipc/worktrees/floating-workspace-directory'
import type {
  StructuredAgentSessionSentMessages,
  StructuredAgentSessionTurnContext
} from '../../native-chat/agent-session-wire/structured-agent-session-turn-context'
import { notebookChange } from '../../../shared/poe2/notebook'
import { isLearning } from '../../../shared/poe2/notebook/learning'
import { liveDetails, onlyParts, partsChanged } from '../../../shared/poe2/live/live-details'
import type { LiveTold } from '../../../shared/poe2/live/live-told'
import { accessTold, isFreeAi, providerOf } from '../access/ai-access'
import { personAsks } from '../access/once-per-request'
import { attachmentsTold } from '../attachments/attachments-door'
import { readLiveAhead } from '../live/live-ahead'
import { notePasted } from '../build-tools/pasted-builds'
import { carryOverReader } from '../chat/carry-over'
import { noteNumbersAsked } from '../build-tools/asked-for-numbers'
import { noteAtlasWords } from '../atlas-tools/asked-words'
import { noteOwnWords } from '../notebook/own-words'
import { documentsAhead } from '../documents/documents-door'
import { readUsedAhead } from '../use-build/used-ahead'
import { readPlanAhead } from '../plan/plan-ahead'
import { readSwapAhead } from '../swap/swap-told'
import { readShoppingAhead } from '../shopping/shopping-ahead'
import {
  companionChatGoingOn,
  readAtlasNow,
  readCompanionInstructions,
  readCompanionNow,
  wasSuggested
} from '../companion-folder'

const SPEAKS_OF_ATLAS =
  /\b(?:atlas|breach|fenda|delirium|del[ií]rio|ritual|expedition|expedi[cç][aã]o|abyss|abismo|incursion|incurs[aã]o|temple|templo|masters?|mestres?|hilda|doryani|jado)\b/i
const KEPT_CHATS = 200
/** Longer than any part waits by itself. The message goes without what is not read by then: until it
 *  goes, the conversation takes no other message and not even a Stop. */
export const MOST_AHEAD_MS = 8_000
/** Many free models are blind, and none may answer as if it had looked. */
const PICTURE_TO_FREE =
  'The player sent a picture with this message. If you cannot see it, say so in one short sentence and never guess what is in it.'

/** The same parts, known to nobody. */
const blank = (parts: Partial<LiveTold> = {}): Partial<LiveTold> =>
  Object.fromEntries(Object.keys(parts).map((part) => [part, undefined]))

type ReadAhead = NonNullable<StructuredAgentSessionTurnContext['mentions']>

/** The character as one conversation knows it, and what went with a message nobody yet knows the AI
 *  read. */
type ToldLive = {
  readonly known: Partial<LiveTold>
  readonly sent: { readonly parts: Partial<LiveTold>; readonly id: string } | null
}
const NOBODY_TOLD: ToldLive = { known: {}, sent: null }

/** What one conversation was told last, by what it is about, and the message it went with; null when
 *  the AI began with it. */
type Told = Map<string, { data: string; id: string | null }>

/** Why a card failed is of that one answer: said once, it is never news again. */
const refusalKept = (told: Told | undefined): Told =>
  new Map([...(told ?? [])].filter(([about]) => about === 'swap'))

/** This message, which stops waiting for what goes ahead of it. */
type Leaving = StructuredAgentSessionSentMessages & { readonly hasLeft: () => boolean }

function leaving(sent: StructuredAgentSessionSentMessages) {
  let hasLeft = false
  let leave = (): void => {}
  const left = new Promise<null>((resolve) => {
    leave = () => {
      hasLeft = true
      resolve(null)
    }
  })
  const timer = setTimeout(leave, MOST_AHEAD_MS)
  return {
    sent: { ...sent, hasLeft: () => hasLeft },
    inTime: <T>(read: Promise<T>): Promise<T | null> => Promise.race([read, left]),
    done: () => clearTimeout(timer)
  }
}

type Chat = {
  told: Told
  live: ToldLive
  /** It began with this launch, so its program kept nothing from before. */
  readonly isNew: boolean
  /** Its program started again and may have kept only a part of what was said. */
  readonly wentOn: boolean
  /** Where its program last shortened it, as far as this app knows. */
  shortenedAt: number | null
}

/**
 * The game helper's side of a conversation: what goes ahead of a message, unseen by the person. The
 * choices and the build go when they are not the ones the AI knows, the plan of small steps when it
 * changes, why the last swap gave no card, the notebook of what the person asked to remember, and the Atlas when it is of use: the person speaks of it, or has its tab open. Of the
 * person's own character, only what the AI does not know yet. All of it
 * goes again until the AI is known to have read it, and once more after its program started again or
 * shortened the conversation.
 */
export function createCompanionSession(
  mentions: ReadAhead,
  isBot: (sessionId: string) => boolean,
  folder: () => string = getDefaultFloatingWorkspacePath,
  readPlan: (sessionId: string) => Promise<string | null> = readPlanAhead,
  carryOver: ReturnType<typeof carryOverReader> = carryOverReader(),
  readLive: (folder: string) => Promise<LiveTold | null> = readLiveAhead,
  readAccess: (sessionId: string) => string | null = accessTold
): {
  instructions: (
    record: Parameters<typeof companionChatGoingOn>[0] & { readonly provider?: string },
    folder: string,
    /** The AI gets the instructions again at this launch even when it goes on. */
    getsThem?: boolean
  ) => Promise<string>
  mentions: ReadAhead
} {
  const chats = new BoundedMap<string, Chat>({ maxEntries: KEPT_CHATS })
  const chatOf = async (
    sessionId: string,
    { shortenedAt }: StructuredAgentSessionSentMessages
  ): Promise<Chat> => {
    const chat = chats.get(sessionId) ?? {
      told: new Map(),
      live: NOBODY_TOLD,
      isNew: false,
      wentOn: false,
      shortenedAt: null
    }
    const at = await shortenedAt().catch(() => 0)
    if (chat.shortenedAt !== null && at > chat.shortenedAt) {
      chat.told = refusalKept(chat.told)
      chat.live = NOBODY_TOLD
    }
    chat.shortenedAt = at
    chats.set(sessionId, chat)
    return chat
  }
  /** `data` when it has to go with this message; the same message handed over again needs it again,
   *  and so does any doubt. */
  const unlessKnown = async (
    { told }: Chat,
    about: string,
    data: string | null,
    { id, wasRead, hasLeft }: Leaving,
    always = false
  ): Promise<string | null> => {
    const last = told.get(about)
    const isKnown =
      last?.data === data &&
      last?.id !== id &&
      (last?.id === null || (last !== undefined && (await wasRead(last.id).catch(() => false))))
    // What comes after the message left was not told to anybody.
    if (data === null || (isKnown && !always) || hasLeft()) {
      return null
    }
    told.set(about, { data, id })
    return data
  }
  const liveAhead = async (
    chat: Chat,
    { id, wasRead, hasLeft }: Leaving
  ): Promise<string | null> => {
    const told = await readLive(folder())
    if (!told) {
      return null
    }
    let { known, sent } = chat.live
    if (sent && sent.id !== id && (await wasRead(sent.id).catch(() => false))) {
      known = { ...known, ...sent.parts }
      sent = null
    }
    // In doubt about what arrived, all of it goes again, even what is back to what it was.
    const names = partsChanged(told, { ...known, ...blank(sent?.parts) })
    if (names.length === 0 || hasLeft()) {
      return null
    }
    const parts = onlyParts(told, names)
    chat.live = { known, sent: { parts, id } }
    return liveDetails(parts, Object.keys(known).length > 0)
  }
  const companionAhead = async (
    sessionId: string,
    words: string,
    { sent, inTime }: ReturnType<typeof leaving>
  ): Promise<readonly (string | null)[]> => {
    const begun = await inTime(
      Promise.all([chatOf(sessionId, sent), readCompanionNow(folder(), sessionId)])
    )
    if (!begun) {
      return []
    }
    const [chat, now] = begun
    const isShorter = chat.wentOn || (chat.shortenedAt ?? 0) > 0
    /** Read only when it is due: it goes over the whole conversation. */
    const once = async (
      about: string,
      isDue: boolean,
      read: () => Promise<string | null>
    ): Promise<string | null> => {
      if (!isDue || (await unlessKnown(chat, about, about, sent)) === null) {
        return null
      }
      const data = await read()
      if (sent.hasLeft()) {
        chat.told.delete(about)
      }
      return data
    }
    const atlas = async (): Promise<string | null> => {
      const { told, isOpen } = await readAtlasNow(folder())
      const asked = SPEAKS_OF_ATLAS.test(words)
      const isDue = told !== null && (asked || isOpen)
      return isDue && (await unlessKnown(chat, 'atlas', told, sent, asked)) !== null
        ? atlasDetails(told).join('\n')
        : null
    }
    /** The AI notes while it talks: only the lines that changed go to who has all the others. */
    const notebook = async (): Promise<string | null> => {
      const last = chat.told.get('notebook')
      const hasLast =
        last !== undefined &&
        last.id !== sent.id &&
        (last.id === null || (await sent.wasRead(last.id).catch(() => false)))
      const whole = await unlessKnown(chat, 'notebook', now.notebook, sent)
      return whole !== null && hasLast ? notebookChange(last.data, whole) : whole
    }
    /** Another card refused for the same reason is told too. */
    const swap = async (): Promise<string | null> => {
      const last = readSwapAhead(sessionId)
      const known = last && `${last.card} ${last.text}`
      return (await unlessKnown(chat, 'swap', known, sent)) && (last?.text ?? null)
    }
    const isFollowing = chat.isNew && now.before.length > 0
    const parts: readonly (() => Promise<string | null>)[] = [
      () => unlessKnown(chat, 'choices', now.told, sent),
      async () => unlessKnown(chat, 'used', await readUsedAhead(sessionId), sent),
      () => unlessKnown(chat, 'access', readAccess(sessionId), sent),
      () => once('before', isFollowing, () => carryOver.fromBefore(now.before)),
      () =>
        once('keepsakes', isShorter || isFollowing, () =>
          carryOver.keepsakes(sessionId, now.before, now.notebook !== null)
        ),
      notebook,
      () => liveAhead(chat, sent),
      atlas,
      async () => unlessKnown(chat, 'plan', await readPlan(sessionId), sent),
      swap,
      async () => unlessKnown(chat, 'shopping', await readShoppingAhead(), sent)
    ]
    return Promise.all(parts.map((part) => inTime(part().catch(() => null))))
  }
  return {
    instructions: async (record, launchFolder, getsThem = false) => {
      const goingOn = companionChatGoingOn(record)
      // Read before the instructions: a change between the two is told again, never missed.
      const { told, notebook } = await readCompanionNow(launchFolder, record.sessionId)
      const instructions = await readCompanionInstructions(
        launchFolder,
        goingOn,
        !isFreeAi(record.provider),
        record.provider === KEY_AGENT
      )
      const hasThem = goingOn === null || getsThem
      const known = Object.entries({ choices: told, notebook }).flatMap(([about, data]) =>
        hasThem && data !== null ? [[about, { data, id: null }] as const] : []
      )
      chats.set(record.sessionId, {
        told: new Map([...refusalKept(chats.get(record.sessionId)?.told), ...known]),
        live: NOBODY_TOLD,
        isNew: goingOn === null,
        wentOn: goingOn !== null,
        shortenedAt: null
      })
      return instructions
    },
    mentions: async (sessionId, message, sent) => {
      const words = messageWords(message)
      // Old conversations, handed over by the app: none of it is said now.
      if (!isBot(sessionId) && isLearning(words)) {
        return null
      }
      const hasPicture =
        !isBot(sessionId) &&
        isFreeAi(providerOf(sessionId)) &&
        message.blocks.some(({ type }) => type === 'image-ref')
      if (!isBot(sessionId)) {
        notePasted(sessionId, words)
        personAsks(sessionId, sent.id)
        noteNumbersAsked(sessionId, words)
        noteAtlasWords(sessionId, words)
        noteOwnWords(sessionId, (await wasSuggested(folder(), words)) ? '' : words)
      }
      const leaves = leaving(sent)
      const [named, attached, pages, ahead] = await Promise.all([
        mentions(sessionId, message, sent),
        isBot(sessionId)
          ? null
          : leaves.inTime(
              attachmentsTold(sessionId, words, providerOf(sessionId)).catch(() => null)
            ),
        isBot(sessionId) ? null : leaves.inTime(documentsAhead(sessionId, words).catch(() => null)),
        isBot(sessionId) ? [] : companionAhead(sessionId, words, leaves)
      ]).finally(leaves.done)
      return (
        [named, ...ahead, pages, attached, hasPicture ? PICTURE_TO_FREE : null]
          .filter(Boolean)
          .join('\n\n') || null
      )
    }
  }
}
