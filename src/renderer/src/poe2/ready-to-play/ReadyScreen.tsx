import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { artUrl } from '../art/class-art'
import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { Brand } from '../shell/Brand'
import { AccessChoice } from './AccessChoice'
import { closeReadyScreen, useReadyScreen } from './ready-screen'
import { ThingRows } from './ThingRows'
import { shownThings, turnThings, waitingThings, type ThingId } from './things'
import { useFilterLook, useKnownThings } from './use-things'
import '../styles/poe2-setup.css'

function OpenScreen({ isAsked }: { isAsked: boolean }): React.JSX.Element {
  const { t } = useText()
  const known = useKnownThings()
  const art = usePoe2Preferences((state) => state.art)
  const things = shownThings(known)
  // What was off when it opened stays in sight after it is turned on.
  const [listed] = useState(() => things.filter(({ isOn }) => !isOn).map(({ id }) => id))
  const [failed, setFailed] = useState<readonly ThingId[]>([])
  const [isBusy, setBusy] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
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
  useEffect(() => heading.current?.focus(), [])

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
  const url = art === 'off' ? null : artUrl('huntress')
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
      <div className="setup" data-step="play">
        {url ? (
          <div
            className="setup-art"
            style={{ '--art': `url("${url}")` } as CSSProperties}
            aria-hidden="true"
          />
        ) : null}
        <header>
          <Brand />
        </header>
        <main>
          <h1 ref={heading} tabIndex={-1}>
            {t(isAsked ? 'readyOpen' : 'readyUpdated')}
          </h1>
          <p className="muted">{t(isAsked ? 'readyOpenNote' : 'readyUpdatedNote')}</p>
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
          <footer>
            {waiting.length > 0 ? (
              <>
                <button
                  type="button"
                  className="primary"
                  disabled={isBusy}
                  onClick={() => void turnAll()}
                >
                  {t('readyAll')}
                </button>
                <button type="button" className="action" onClick={closeReadyScreen}>
                  {t(isAsked || shown.some(({ isOn }) => isOn) ? 'done' : 'notNow')}
                </button>
              </>
            ) : (
              <button type="button" className="primary" onClick={closeReadyScreen}>
                {t('done')}
              </button>
            )}
          </footer>
        </main>
      </div>
    </dialog>
  )
}

/** The first run's step again: for who updates, with only what is off, and from Settings. */
export function ReadyScreen(): React.JSX.Element | null {
  const open = useReadyScreen((state) => state.open)
  return open ? <OpenScreen key={open} isAsked={open === 'asked'} /> : null
}
