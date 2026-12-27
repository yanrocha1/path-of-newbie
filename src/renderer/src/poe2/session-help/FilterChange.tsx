import { useState } from 'react'
import type { FilterReceipt } from '../../../../shared/poe2/session-help/filter-receipt'
import { ChangeLine } from '../chat/ChangeLine'
import { useText } from '../i18n/use-text'
import { kindList, stepName } from './clean-words'
import { askHelp, useSessionHelp } from './session-help-store'

/** What the AI changed in the filter. It goes back only while nothing else changed it after. */
export function FilterChange({ change }: { change: FilterReceipt }): React.JSX.Element {
  const { id, from, to, keep, mayHide } = change
  const text = useText()
  const { t } = text
  const byAi = useSessionHelp(({ state }) => state?.filter.cleaning.byAi ?? null)
  const trouble = useSessionHelp(({ state }) => state?.filter.trouble ?? null)
  const [doing, setDoing] = useState(false)
  const [hasFailed, setHasFailed] = useState(false)
  const isMine = byAi?.id === id
  const said = [
    t('filterByAi'),
    ...(from === to
      ? []
      : [t('cleanAskedStep', { from: stepName(text, from), to: stepName(text, to) })]),
    ...(keep.length > 0 ? [t('cleanAskedKeep', { kinds: kindList(text, keep) })] : []),
    ...(mayHide.length > 0 ? [t('cleanAskedMayHide', { kinds: kindList(text, mayHide) })] : [])
  ].join(' ')
  const undo = async (): Promise<void> => {
    setDoing(true)
    setHasFailed(!(await askHelp((api) => api.clean({ undo: id }))))
    setDoing(false)
  }
  const isUndone = isMine && byAi.isUndone
  return (
    <ChangeLine
      icon="filter"
      said={isUndone ? t('filterByAiUndone') : said}
      undo={isMine && !isUndone ? { words: t('docUndo'), press: () => void undo() } : null}
      disabled={doing}
      problem={hasFailed || (isMine && !isUndone && trouble) ? t('sessionHelpFailed') : null}
    />
  )
}
