import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useText } from '../i18n/use-text'
import { SetupPage, SetupScreen, titleParts } from '../setup/SetupScreen'
import { Button } from '../system/Button'
import { ScreenTitle } from '../system/ScreenTitle'
import { AccessChoice } from './AccessChoice'
import { closeReadyScreen, useReadyScreen } from './ready-screen'
import { ThingRows } from './ThingRows'
import { shownThings, turnThings, waitingThings, type ThingId } from './things'
import { useFilterLook, useKnownThings } from './use-things'

function OpenScreen({ isAsked }: { isAsked: boolean }): React.JSX.Element {
  const { t } = useText()
  const known = useKnownThings()
  const things = shownThings(known)
  // What was off when it opened stays in sight after it is turned on.
  const [listed] = useState(() => things.filter(({ isOn }) => !isOn).map(({ id }) => id))
  const [failed, setFailed] = useState<readonly ThingId[]>([])
  const [isBusy, setBusy] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  useFilterLook()
  useLayoutEffect(() => {
    const element = dialog.current
    const before = document.activeElement
    element?.showModal()
    return () => {
      element?.close()
      if (before instanceof HTMLElement) {
        before.focus()
      }
    }
  }, [])
  // It is read from its title.
  useEffect(() => {
    const heading = dialog.current?.querySelector('h1')
    heading?.setAttribute('tabindex', '-1')
    heading?.focus()
  }, [])

  const shown = isAsked ? things : things.filter(({ id }) => listed.includes(id))
  const waiting = waitingThings(shown)
  const turn = async (
    wants: readonly { id: ThingId; on: boolean }[]
  ): Promise<readonly ThingId[]> => {
    setBusy(true)
    const notDone = await turnThings(wants)
    setBusy(false)
    setFailed((before) => [
      ...before.filter((id) => !wants.some((want) => want.id === id)),
      ...notDone
    ])
    return notDone
  }
  const turnAll = async (): Promise<void> => {
    if ((await turn(waiting.map(({ id }) => ({ id, on: true })))).length === 0) {
      closeReadyScreen()
    }
  }
  return (
    <dialog
      ref={dialog}
      className="ready-screen"
      aria-label={t('readyOpen')}
      onCancel={(event) => {
        // Esc in a list or window opened over it also gets here.
        if (event.target === event.currentTarget) {
          event.preventDefault()
          closeReadyScreen()
        }
      }}
    >
      <SetupScreen step="play" painting="camp">
        <SetupPage
          footer={
            waiting.length > 0 ? (
              <>
                <Button kind="main" disabled={isBusy} onClick={() => void turnAll()}>
                  {t('readyAll')}
                </Button>
                <Button kind="word" onClick={closeReadyScreen}>
                  {t(isAsked || shown.some(({ isOn }) => isOn) ? 'done' : 'notNow')}
                </Button>
              </>
            ) : (
              <Button kind="main" onClick={closeReadyScreen}>
                {t('done')}
              </Button>
            )
          }
        >
          <ScreenTitle
            long
            overPicture
            {...titleParts(t(isAsked ? 'readyOpenTitle' : 'readyUpdated'))}
          >
            <p>{t(isAsked ? 'readyOpenNote' : 'readyUpdatedNote')}</p>
          </ScreenTitle>
          <div className="setup-body">
            <ThingRows
              rows={shown}
              known={known}
              failed={failed}
              disabled={isBusy}
              onTurn={(id, on) => void turn([{ id, on }])}
            />
            {isAsked ? (
              <AccessChoice onPick={(mode) => window.api.poe2AiAccess.setNewChatMode(mode)} />
            ) : null}
          </div>
        </SetupPage>
      </SetupScreen>
    </dialog>
  )
}

/** The first run's step again: for who updates, with only what is off, and from Settings. */
export function ReadyScreen(): React.JSX.Element | null {
  const open = useReadyScreen((state) => state.open)
  return open ? <OpenScreen key={open} isAsked={open === 'asked'} /> : null
}
