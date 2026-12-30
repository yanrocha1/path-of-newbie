import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useCopiedItem } from '../copied-item/copied-item-store'
import { useCount } from '../count/count-store'
import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useReadyScreen } from '../ready-to-play/ready-screen'
import { SetupPage, SetupScreen, titleParts } from '../setup/SetupScreen'
import { Button } from '../system/Button'
import { ScreenTitle } from '../system/ScreenTitle'
import { ToldThings, type Told } from './ToldThings'

function OpenScreen({ has, onDone }: { has: Told; onDone: () => void }): React.JSX.Element {
  const { t } = useText()
  const dialog = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const element = dialog.current
    const before = document.activeElement
    element?.showModal()
    // It is read from its title.
    const heading = element?.querySelector('h1')
    heading?.setAttribute('tabindex', '-1')
    heading?.focus()
    return () => {
      element?.close()
      if (before instanceof HTMLElement) {
        before.focus()
      }
    }
  }, [])
  return (
    <dialog
      ref={dialog}
      className="ready-screen"
      aria-label={t('setupTold').replaceAll('*', '')}
      onCancel={(event) => {
        event.preventDefault()
        onDone()
      }}
    >
      <SetupScreen step="told" painting="camp">
        <SetupPage
          footer={
            <Button kind="main" onClick={onDone}>
              {t('countOk')}
            </Button>
          }
        >
          <ScreenTitle long overPicture {...titleParts(t('setupTold'))}>
            <p>{t(has.price && has.count ? 'toldBoth' : 'toldOne')}</p>
          </ScreenTitle>
          <div className="setup-body">
            <ToldThings has={has} />
          </div>
        </SetupPage>
      </SetupScreen>
    </dialog>
  )
}

/** The same step of the first run, once: for who already used the app, and for who went through the
 *  first run without having it in sight. */
export function ToldScreen(): React.JSX.Element | null {
  const isPrice = useCopiedItem(
    ({ state }) => state?.on === true && state.asksSite !== undefined && state.siteUntold === true
  )
  const isCount = useCount(({ state }) => state?.isHere === true && state.notice)
  const isUsed = usePoe2Preferences(({ setupDone }) => setupDone)
  // Under another screen it would not be seen.
  const isFree = useReadyScreen(({ open }) => open === null)
  const isPending = isUsed && (isPrice || isCount)
  /** It stays until the person leaves it, to say what turning one off did. */
  const [has, setHas] = useState<Told | null>(null)
  const [isDone, setDone] = useState(false)
  useEffect(() => {
    if (!isPending) {
      // One can come later: copying was off, and is turned on.
      setDone(false)
    } else if (isFree && !isDone) {
      // The two are known at different moments.
      setHas((now) => ({
        price: isPrice || now?.price === true,
        count: isCount || now?.count === true
      }))
    }
  }, [isPending, isFree, isDone, isPrice, isCount])
  const leave = (): void => {
    setDone(true)
    setHas(null)
  }
  return has ? <OpenScreen has={has} onDone={leave} /> : null
}
