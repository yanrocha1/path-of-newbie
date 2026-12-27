import { useState } from 'react'
import type { NeverSinkReceipt } from '../../../../shared/poe2/session-help'
import { ChangeLine } from '../chat/ChangeLine'
import type { Poe2Texts } from '../i18n/texts'
import { useText } from '../i18n/use-text'
import { baseName } from './help-words'
import { askHelp, useSessionHelp } from './session-help-store'

function saidOf(text: Poe2Texts, change: NeverSinkReceipt): string {
  const { t } = text
  switch (change.to) {
    case 'newest':
      return t('sinkByAiNewest', { version: change.version })
    case 'back':
      return t('sinkByAiBack', { name: baseName(text, change.before) })
    case 'carry':
      return t('sinkByAiCarry', {
        n: change.blocks,
        version: change.version,
        name: change.from
      })
  }
}

/** The version the AI put under the filter. It goes back only while nothing else changed it after. */
export function NeverSinkChange({ change }: { change: NeverSinkReceipt }): React.JSX.Element {
  const text = useText()
  const { t } = text
  const byAi = useSessionHelp(({ state }) => state?.filter.neverSink.byAi ?? null)
  const [doing, setDoing] = useState(false)
  const [hasFailed, setHasFailed] = useState(false)
  const isMine = byAi?.id === change.id
  const isUndone = isMine && byAi.isUndone
  const undo = async (): Promise<void> => {
    setDoing(true)
    setHasFailed(!(await askHelp((api) => api.neverSink({ undo: change.id }))))
    setDoing(false)
  }
  return (
    <ChangeLine
      icon="filter"
      said={isUndone ? t('filterByAiUndone') : saidOf(text, change)}
      undo={isMine && !isUndone ? { words: t('docUndo'), press: () => void undo() } : null}
      disabled={doing}
      problem={hasFailed && !isUndone ? t('sessionHelpFailed') : null}
    />
  )
}
