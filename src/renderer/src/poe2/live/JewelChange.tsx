import { useState } from 'react'
import type { JewelReceipt } from '../../../../shared/poe2/live/jewel-receipt'
import { ChangeLine } from '../chat/ChangeLine'
import { useText } from '../i18n/use-text'
import { takeJewelOut, undoWear, useOwnPieces, wearPieces } from './own-pieces-store'

/** What the AI did with a jewel, or asks to. It goes back only while nothing else changed after it. */
export function JewelChange({ change }: { change: JewelReceipt }): React.JSX.Element {
  const { t } = useText()
  const byAi = useOwnPieces(({ pieces }) => pieces.byAi)
  const waiting = useOwnPieces(({ pieces }) => pieces.asked)
  const [doing, setDoing] = useState(false)
  const [hasFailed, setHasFailed] = useState(false)
  const { id, name, to, isDone } = change
  const asked = waiting?.id === id ? waiting : null
  const isMine = byAi?.id === id
  const isUndone = isMine && byAi.isUndone
  const press = (work: () => Promise<boolean>) => async (): Promise<void> => {
    setDoing(true)
    setHasFailed(!(await work()))
    setDoing(false)
  }
  const accept = asked && {
    words: t('jewelAccept'),
    press: press(() =>
      asked.text === null
        ? takeJewelOut(asked.slot)
        : wearPieces([{ slot: asked.slot, text: asked.text }])
    )
  }
  const isPlace = to === 'place'
  const said = isUndone
    ? 'jewelByAiUndone'
    : asked
      ? isPlace
        ? 'jewelByAiAsk'
        : 'jewelByAiAskOut'
      : !isDone && !isMine
        ? 'jewelByAiOver'
        : isPlace
          ? 'jewelByAi'
          : 'jewelByAiOut'
  return (
    <ChangeLine
      icon="tree"
      said={t(said, { name })}
      undo={accept ?? (isMine && !isUndone ? { words: t('undo'), press: press(undoWear) } : null)}
      disabled={doing}
      problem={hasFailed ? t('jewelNotDone') : null}
    />
  )
}
