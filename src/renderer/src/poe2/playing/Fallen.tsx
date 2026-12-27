import { useRef } from 'react'
import { askInConversation } from '../chat/ask-in-conversation'
import type { Poe2Texts } from '../i18n/texts'
import { useText } from '../i18n/use-text'
import { useLive } from '../live/live-store'
import { useOpens } from '../motion/use-opens'
import { Icon } from '../shell/Icon'
import { endFallen, isOffered, openFallen, useFallen } from './fallen-offer'
import { useIsInGame } from './live-character'
import { useWeakPoints, type WeakPoints } from './use-weak-points'
import '../styles/poe2-fallen.css'

/** Ready for the conversation; only the person sends it. */
export function fallenQuestion({ t }: Pick<Poe2Texts, 't'>, { points, of }: WeakPoints): string {
  const list = points.map(({ title, why }) => `${title} (${why})`).join('; ')
  return list
    ? t(of === 'person' ? 'fallenQuestionOwn' : 'fallenQuestionBuild', { list })
    : t('fallenQuestion')
}

function Answer({ death }: { death: string }): React.JSX.Element {
  const { t } = useText()
  const weak = useWeakPoints()
  const { points, of, isMeasuring } = weak
  const box = useRef<HTMLElement>(null)
  useOpens(box)
  return (
    <section ref={box} className="pl-fallen" aria-label={t('fallenTitle')}>
      {points.length > 0 ? (
        <>
          <h2>{t(of === 'person' ? 'fallenOwn' : 'fallenBuild')}</h2>
          <ul>
            {points.map(({ key, icon, title, why }) => (
              <li key={key}>
                <Icon name={icon} size={22} />
                <div>
                  <strong>{title}</strong>
                  <span>{why}</span>
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p>{t(of ? 'fallenNone' : isMeasuring ? 'calculating' : 'fallenUnknown')}</p>
      )}
      <footer>
        <button
          type="button"
          className="secondary"
          title={t('copiedAskText')}
          onClick={() => {
            askInConversation(fallenQuestion({ t }, weak))
            endFallen(death)
          }}
        >
          {t('fallenAsk')}
        </button>
        <button type="button" className="quiet" onClick={() => endFallen(death)}>
          {t('close')}
        </button>
      </footer>
    </section>
  )
}

/** Help after a death: one quiet line, or the answer once it is asked for. */
export type FallenHelp = { readonly line: React.ReactNode; readonly answer: React.ReactNode }

/** Null with no death to help with, with the build of another character on the screens, or after the person was done with it. Only in the app's own
 *  window. */
export function useFallenHelp(): FallenHelp | null {
  const death = useLive(({ state }) => state?.death)
  const { answered, open } = useFallen()
  const isInGame = useIsInGame()
  if (death === undefined || !isInGame || !(open || isOffered(death, answered))) {
    return null
  }
  return open
    ? { line: null, answer: <Answer death={death} /> }
    : { line: <Offer death={death} />, answer: null }
}

function Offer({ death }: { death: string }): React.JSX.Element {
  const { t } = useText()
  return (
    <div className="pl-fallen-offer">
      <button type="button" className="pl-ahead" onClick={openFallen}>
        <Icon name="shield" size={18} inherit />
        <span>{t('fallenOffer')}</span>
      </button>
      <button
        type="button"
        className="pl-fallen-close"
        aria-label={t('notNow')}
        title={t('notNow')}
        onClick={() => endFallen(death)}
      >
        <Icon name="close" size={16} inherit />
      </button>
    </div>
  )
}
