import { useRef } from 'react'
import type { PlayingAhead } from '../../../../shared/poe2/windows/playing-ahead'
import { useOpens } from '../motion/use-opens'
import { Ember } from '../shell/Ember'
import { Icon } from '../shell/Icon'
import { AHEAD_ICONS } from './AheadLine'
import type { PlayingPart } from './playing-part'

/** Where to get what will lack: numbers of the engine on the person as they are, never advice of the
 *  AI. */
export function PlayingWhere(
  props: Pick<PlayingPart, 'texts'> & {
    ahead: PlayingAhead
    onAgain: () => void
    onClose: () => void
  }
): React.JSX.Element {
  const { texts, ahead, onAgain, onClose } = props
  const { t } = texts
  const { where } = ahead
  const isRead = where !== null && where !== 'calculating'
  const box = useRef<HTMLElement>(null)
  const close = useRef<HTMLButtonElement>(null)
  useOpens(box)
  return (
    <section
      ref={box}
      className="pl-where"
      aria-label={t('aheadShow')}
      aria-busy={!isRead}
      onKeyDown={(event) => event.key === 'Escape' && onClose()}
    >
      <button
        ref={close}
        type="button"
        className="pl-close"
        aria-label={t('close')}
        // eslint-disable-next-line jsx-a11y/no-autofocus -- the person just opened this
        autoFocus
        onClick={onClose}
      >
        <Icon name="close" size={18} />
      </button>
      <h2>
        <Icon name={AHEAD_ICONS[ahead.what]} size={22} />
        {t('aheadShow')}
      </h2>
      {ahead.why ? <p>{ahead.why}</p> : null}
      {isRead ? (
        <>
          {where.rows.length > 0 ? (
            <ol>
              {where.rows.map(({ place, name, line, gives }) => (
                <li key={`${place} ${line}`}>
                  <strong>{line}</strong>
                  <span>{[place, name, gives].filter(Boolean).join(' · ')}</span>
                </li>
              ))}
            </ol>
          ) : null}
          <p>{where.note}</p>
          {where.again ? (
            <button
              type="button"
              className="action"
              onClick={() => {
                // This button goes away while it is measured, and Escape must still close the box.
                close.current?.focus()
                onAgain()
              }}
            >
              {t('aheadAgain')}
            </button>
          ) : null}
        </>
      ) : (
        <p role="status">
          <Ember moving size={16} /> {t('wishCalculating')}
        </p>
      )}
    </section>
  )
}
