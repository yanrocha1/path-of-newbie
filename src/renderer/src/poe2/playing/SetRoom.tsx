import { useState } from 'react'
import { isImeOwnedKeyboardEvent } from '@/lib/text-input/ime/ime-composition-keyboard-event'
import { isRoom, MOST_ROOM, type WeaponSet } from '../../../../shared/poe2/live/said-rooms'
import type { PlayingSetNow } from '../../../../shared/poe2/windows/playing-sets'
import type { PlayingPart } from './playing-part'

/** In a low window it opens under what is seen. */
const isOpened = (form: HTMLElement | null): void => form?.scrollIntoView({ block: 'nearest' })

/** Where the person writes how many points the game still lets them put in a set of weapons. */
export function SetRoom(
  props: Pick<PlayingPart, 'act' | 'texts'> & {
    set: WeaponSet
    now: PlayingSetNow
    onClose: () => void
  }
): React.JSX.Element {
  const { set, now, act, onClose } = props
  const { t } = props.texts
  const [typed, setTyped] = useState(now.said ? String(now.open) : '')
  const value = typed === '' ? null : Number(typed)
  const { most = MOST_ROOM } = now
  const isUnknown = now.lost && !now.said
  const isTooMany = value !== null && value > most
  const say = (open: number | null): void => {
    act({ name: 'playing-room', set, open })
    onClose()
  }
  return (
    <form
      ref={isOpened}
      className="set-room"
      role="dialog"
      aria-label={t('setShort', { n: set })}
      onSubmit={(event) => {
        event.preventDefault()
        if (isRoom(value) && !isTooMany) {
          say(value)
        }
      }}
    >
      <label>
        <span>{t('setRoomAsk', { n: set })}</span>
        <input
          autoFocus
          inputMode="numeric"
          maxLength={2}
          placeholder={isUnknown ? '' : String(now.open)}
          value={typed}
          onFocus={(event) => event.target.select()}
          onChange={(event) => setTyped(event.target.value.replace(/\D/g, ''))}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && isImeOwnedKeyboardEvent(event)) {
              event.preventDefault()
            }
          }}
        />
      </label>
      <p>
        {isTooMany
          ? t('setRoomMost', { n: most })
          : t(
              now.said === 'sure'
                ? 'setRoomYours'
                : now.said === 'unsure'
                  ? 'setLookAgain'
                  : isUnknown
                    ? 'setRoomLost'
                    : 'setRoomSupposed',
              { n: now.open }
            )}
        {now.off && !now.lost && !isTooMany
          ? ` ${t('setRoomOff', { n: now.has, was: now.has - now.off })}`
          : null}
      </p>
      <div>
        <button type="submit" className="primary" disabled={!isRoom(value) || isTooMany}>
          {t('setRoomUse')}
        </button>
        {now.said ? (
          <button type="button" className="action" onClick={() => say(null)}>
            {t('setRoomErase')}
          </button>
        ) : null}
      </div>
    </form>
  )
}
