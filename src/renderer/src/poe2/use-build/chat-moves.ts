import type { ChatMove } from '../../../../shared/poe2/use-build'
import { AIS, type AiId } from '../ai/ai-registry'
import { loadBuild, switchToImportedBuild } from '../build/current-build'
import { levelText } from '../build/level-text'
import { loadKeptBuilds, useKeptBuilds } from '../build/kept-builds'
import { chatPlace, withMain, type ChatBuilds } from '../chat/chat-builds'
import { selectChat } from '../chat/chat-selection'
import { companionTabs } from '../chat/current-chat'
import { isChatWith } from '../chat/kept-chats'
import { textsIn } from '../i18n/texts'
import {
  savePreferences,
  updatePreferences,
  usePoe2Preferences
} from '../preferences/preferences-store'

/** Takes this conversation from whoever had it. The build it leaves goes on in the newest of the
 *  others it has with that AI. `open`: those of that AI, the oldest first. */
export function withoutChat(
  saved: ChatBuilds,
  { sessionId, ai, open }: { sessionId: string; ai: AiId; open: readonly string[] }
): ChatBuilds {
  const builds = Object.entries(saved.builds).map(([place, one]) => {
    if (one.main[ai] !== sessionId && one.latest !== sessionId) {
      return [place, one] as const
    }
    const { [ai]: _, ...others } = one.main
    const next = open.findLast((each) => each !== sessionId && saved.whose[each] === place)
    const main = one.main[ai] === sessionId ? { ...others, ...(next && { [ai]: next }) } : one.main
    const { latest: before, ...rest } = one
    const latest = before === sessionId ? (next ?? Object.values(main)[0]) : before
    return [place, { ...rest, main, ...(latest && { latest }) }] as const
  })
  return { ...saved, builds: Object.fromEntries(builds) }
}

/** Gives the conversation to its build of now, with all that was said in it. */
function moveChat({ sessionId, build: id }: ChatMove): void {
  const { kept } = useKeptBuilds.getState()
  const build = kept.find((one) => one.id === id)
  const tabs = companionTabs()
  const ai = AIS.find(({ agent }) =>
    tabs.some((tab) => tab.entityId === sessionId && isChatWith(agent)(tab))
  )
  if (!build || !ai) {
    // The person took the build or the conversation out meanwhile.
    return
  }
  const mine = tabs.filter(isChatWith(ai.agent))
  const { chatBuilds, chatCharacters, language } = usePoe2Preferences.getState()
  const open = mine.toSorted((a, b) => a.createdAt - b.createdAt).map(({ entityId }) => entityId)
  const left = withoutChat(chatBuilds, { sessionId, ai: ai.id, open })
  const others = kept.filter((one) => one.id !== id).flatMap(({ owner }) => owner.exact)
  const place = chatPlace(left, build.owner, others).id
  const next = withMain(left, build.owner, { id: place, ai: ai.id, sessionId })
  const who = `${build.ascendancy || build.className} · ${levelText(textsIn(language), build.level)}`
  updatePreferences({
    chatCharacters: { ...chatCharacters, [sessionId]: who },
    chatBuilds: build.current ? next : { ...next, current: chatBuilds.current }
  })
  if (build.current) {
    selectChat(ai.id, { kind: 'main' })
  }
}

let moving: Promise<void> = Promise.resolve()
let isReady = false

async function moveAll(): Promise<void> {
  const moves = await window.api.poe2UseBuild.moves()
  if (moves.length === 0) {
    return
  }
  await loadKeptBuilds()
  await loadBuild()
  if (moves.some(({ build }) => useKeptBuilds.getState().kept[0]?.id === build)) {
    switchToImportedBuild()
  }
  moves.forEach(moveChat)
  // On the disk before main forgets it: an app that falls here does it again.
  await savePreferences()
  for (const { id } of moves) {
    await window.api.poe2UseBuild.moved(id)
  }
}

/** Also at the start, once the build is read: an app that fell in the middle goes on from here. */
export function moveChats(): Promise<void> {
  isReady = true
  moving = moving
    .then(moveAll)
    .catch((error: unknown) => console.error('[poe2] the conversation did not go along', error))
  return moving
}

export const watchChatMoves = (): (() => void) =>
  window.api.poe2UseBuild.onChanged(() => {
    if (isReady) {
      void moveChats()
    }
  })
