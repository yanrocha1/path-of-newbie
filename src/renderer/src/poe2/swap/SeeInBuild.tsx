import { showSavedSets } from '../build/current-build'
import { useHighlightNumber } from '../highlight/highlight-store'
import { useText, type TextKey } from '../i18n/use-text'
import { showPiece } from '../shell/shell-place'
import { useSwapTargets } from './swap-store'

/** Takes the person to the first place the card touches, by the number it has there. */
export function SeeInBuild(props: {
  id: string
  answerId: string
  label?: TextKey
}): React.JSX.Element | null {
  const { t } = useText()
  const [target] = useSwapTargets(props.id)
  const number = useHighlightNumber(target ?? 'stat:life', props.answerId)
  return target && number !== null ? (
    <button
      type="button"
      className="poe2-mark"
      data-number={number}
      onClick={() => {
        showSavedSets()
        showPiece(target, number)
      }}
    >
      {t(props.label ?? 'swapSee')}
    </button>
  ) : null
}
