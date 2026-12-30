import { useEffect, useRef } from 'react'
import { useText } from '../i18n/use-text'
import { CleanCard } from '../session-help/CleanNews'
import { closeCountNotice, countWasShown, turnCount, useCount } from './count-store'

/** Folded or behind another notice, it was not read. */
const READ = 0.9

function Told(): React.JSX.Element {
  const { t } = useText()
  const place = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const watch = new IntersectionObserver(
      (entries) => {
        if (entries.some(({ intersectionRatio }) => intersectionRatio >= READ)) {
          countWasShown()
          watch.disconnect()
        }
      },
      { threshold: READ }
    )
    if (place.current) {
      watch.observe(place.current)
    }
    return () => watch.disconnect()
  }, [])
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

/** For who did not pass by the end of the first run with it: nothing leaves before this is seen. */
export function CountNotice(): React.JSX.Element | null {
  return useCount(({ state }) => state?.isHere === true && state.notice) ? <Told /> : null
}
