import type { SwapRefusal } from '../../../../shared/poe2/swap'
import { askInConversation } from '../chat/ask-in-conversation'
import { useText, type TextKey } from '../i18n/use-text'
import { startBring } from '../bring/bring-store'
import { useGameWords } from '../game-tip/use-game-words'
import { SeeInBuild } from './SeeInBuild'
import { sayRefusal } from './swap-words'
import type { SwapRefused } from './swap-store'

type Exit = 'again' | 'bring' | 'paste' | 'ask'

/** Every refusal asks the AI for another swap, but for the ones with a shorter way out. */
const EXITS: Partial<Readonly<Record<SwapRefusal, Exit>>> = {
  'no-build': 'bring',
  'low-memory': 'again',
  timeout: 'again',
  'engine-error': 'again',
  stale: 'again',
  'numbers-differ': 'again',
  'no-item-text': 'paste',
  'many-items': 'paste',
  'unreadable-item': 'paste',
  'lines-missed': 'paste'
}
const LABEL: Readonly<Record<Exit, TextKey>> = {
  again: 'swapAgain',
  bring: 'bringBuild',
  paste: 'swapPaste',
  ask: 'swapAskAnother'
}

/** What the person can still do with a swap the app could not make. */
export function SwapExit(props: {
  id: string
  answerId: string
  refusal: SwapRefused
  again: (() => void) | undefined
}): React.JSX.Element {
  const { t } = useText()
  const words = useGameWords()
  const { refusal, again } = props
  const exit = EXITS[refusal.reason] ?? 'ask'
  const act = (): void => {
    switch (exit) {
      case 'again':
        return again?.()
      case 'bring':
        return startBring()
      case 'paste':
        return askInConversation(t('swapPasteWords'))
      case 'ask':
        return askInConversation(t('swapAskWords', { why: sayRefusal({ t }, words, refusal) }))
    }
  }
  return (
    <div className="swap-buttons">
      <button type="button" className="secondary" onClick={act}>
        {t(LABEL[exit])}
      </button>
      <SeeInBuild id={props.id} answerId={props.answerId} label="swapSeePoint" />
    </div>
  )
}
