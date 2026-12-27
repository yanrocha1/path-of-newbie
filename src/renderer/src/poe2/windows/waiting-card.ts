import { useAtlasOpen } from '../atlas/atlas-data'
import { useAtlasId } from '../atlas/atlas-store'
import { useText } from '../i18n/use-text'
import { useAtlasCards } from '../proposal/atlas-proposal'
import { useSwaps } from '../swap/swap-store'

const isOf = (conversation: string, sessionId: string): boolean =>
  conversation.endsWith(`:${sessionId}`)

/** The card of this conversation that still waits for the person, in words. Only the app has its
 *  buttons, so the small windows just say so. */
export function useWaitingCard(sessionId: string | null): string | null {
  const { t } = useText()
  const swap = useSwaps((all) => {
    const [, last] =
      Object.entries(all).findLast(([id]) =>
        isOf(id.slice(0, id.lastIndexOf('/')), sessionId ?? '')
      ) ?? []
    const { answer = null } = last ?? {}
    const card = answer?.status === 'ready' ? answer.card : null
    return card ? ((card.in.at(-1) ?? card.out[0])?.name ?? null) : null
  })
  const atlas = useAtlasId()
  const isAtlasOpen = useAtlasOpen()
  const hasSteps = useAtlasCards((all) => {
    const last = Object.values(all)
      .filter(({ chat }) => isOf(chat, sessionId ?? ''))
      .toSorted((one, other) => one.at - other.at)
      .at(-1)
    return last?.decision === 'pending' && last.fitted && last.atlas === atlas
  })
  if (sessionId === null) {
    return null
  }
  if (swap) {
    return t('winTradeWaits', { item: swap })
  }
  return hasSteps && isAtlasOpen ? t('winAtlasWaits') : null
}
