import type { OwnSlot } from '../../../../shared/poe2/live'
import { useCopiedItem } from '../copied-item/copied-item-store'
import { useText } from '../i18n/use-text'
import { sayBare } from '../live/own-pieces-store'
import { turnCopyOn, useCopiedKnown } from '../live/play-beside'
import { SLOT_WORDS } from '../live/slot-words'
import { Button } from '../system/Button'
import { ListRow, Rows } from '../system/Rows'

/** Which pieces the app does not know, each with the way to say there is none. */
export function CopyPieces(props: {
  slots: readonly OwnSlot[]
  /** The board beside it already shows which ones. */
  isBrief?: boolean
}): React.JSX.Element {
  const { slots, isBrief } = props
  const { t } = useText()
  useCopiedKnown()
  const copied = useCopiedItem(({ state }) => state)
  return (
    <>
      {copied && !copied.on ? (
        <div className="im-acts im-of-before" role="status">
          <p>{t('playCopyOff')}</p>
          <Button kind="main" onClick={turnCopyOn}>
            {t('liveTurnOn')}
          </Button>
        </div>
      ) : null}
      {copied?.on && copied.broken ? (
        <p className="im-old" role="status">
          {t('setCopiedBroken')}
        </p>
      ) : null}
      {isBrief ? null : (
        <section className="im-look im-copy" data-many={slots.length > 4 || undefined}>
          <h2>{t('foundToCopy')}</h2>
          <Rows label={t('foundToCopy')}>
            {slots.map((slot) => (
              <ListRow
                key={slot}
                title={t(SLOT_WORDS[slot])}
                aside={
                  <Button
                    kind="word"
                    aria-label={t('foundIsBareOf', { place: t(SLOT_WORDS[slot]) })}
                    onClick={() => void sayBare([slot])}
                  >
                    {t('foundIsBare')}
                  </Button>
                }
              />
            ))}
          </Rows>
        </section>
      )}
      {slots.length > 1 && !isBrief ? (
        <div className="im-acts">
          <Button kind="word" onClick={() => void sayBare(slots)}>
            {t('foundRestIsBare')}
          </Button>
        </div>
      ) : null}
    </>
  )
}
