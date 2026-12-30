import { useText } from '../i18n/use-text'
import { CleanCard } from '../session-help/CleanNews'
import { closeCountNotice, turnCount, useCount } from './count-store'
import { useCountSeen } from './use-count-seen'

function Told(): React.JSX.Element {
  const { t } = useText()
  const { place } = useCountSeen()
  return (
    <div ref={place}>
      <CleanCard
        icon="overview"
        title={t('countNotice')}
        lines={[t('countNoticeText')]}
        main={{ words: t('countOk'), press: closeCountNotice }}
        other={{ words: t('countOff'), press: () => void turnCount(false) }}
      />
    </div>
  )
}

function NotKept(): React.JSX.Element {
  const { t } = useText()
  return (
    <CleanCard
      icon="alert"
      title={t('countNotKept')}
      lines={[t('countOffFailed')]}
      main={{ words: t('updateAgain'), press: () => void turnCount(false) }}
      other={{ words: t('countOk'), press: () => useCount.setState({ failed: null }) }}
    />
  )
}

/** For who did not see it at the end of the first run: nothing leaves before this is seen. */
export function CountNotice(): React.JSX.Element | null {
  const isTold = useCount(({ state }) => state?.isHere === true && state.notice)
  const isNotKept = useCount(({ failed }) => failed === 'off')
  return isNotKept ? <NotKept /> : isTold ? <Told /> : null
}
