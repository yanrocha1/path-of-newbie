import { useCopiedItem } from '../copied-item/copied-item-store'
import { useText } from '../i18n/use-text'
import { useLive } from '../live/live-store'

/** What to do with the build now. What is still off has its own offer, with what it reads, in the
 *  next step of the first run or above the conversation; nothing here tells them to use it. */
export function NextStep(): React.JSX.Element {
  const { t } = useText()
  const follows = useLive(({ state }) => state?.on === true)
  const copies = useCopiedItem(({ state }) => state?.on === true && !state.broken)
  return (
    <>
      <p>{t('bringNext')}</p>
      {follows ? <p>{t('bringNextFollows')}</p> : null}
      {copies ? <p>{t('bringNextCopy')}</p> : null}
    </>
  )
}
