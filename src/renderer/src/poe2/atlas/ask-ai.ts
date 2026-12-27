import { aiById } from '../ai/ai-registry'
import { useBring } from '../bring/bring-state'
import { useAccount } from '../chat/use-account'
import { useLimitTold } from '../chat/limit-told'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useShellPlace } from '../shell/shell-place'
import { useShownChat } from '../windows/shown-chat'

/** Says it in the conversation in the person's name; what they were writing there stays. */
export function askForRoute(text: string): void {
  useBring.setState({ asking: text, askedAlone: true })
  useShellPlace.setState({ chatting: true })
}

export const forgetAsking = (): void => useBring.setState({ asking: null, askedAlone: false })

/** Whether a message would be answered now: without that, the app makes the route by itself. */
export function useAiCanAnswer(): boolean {
  const { ai, aiLater } = usePoe2Preferences()
  const { blocked, installed, signedIn } = useAccount(aiById(ai))
  const isOut = useLimitTold(({ answers }) => answers > 0)
  const { problem } = useShownChat()
  const isLater = aiLater && !(installed === true && signedIn)
  return !isLater && blocked === null && !isOut && problem !== 'ai-limit'
}
