import { useEffect, useEffectEvent } from 'react'
import type { CopiedItemWanted } from '../../../../shared/poe2/copied-item'
import { useText } from '../i18n/use-text'
import { keptByCopying, wearThere } from '../live/own-pieces-store'
import { CopiedHere } from './CopiedHere'
import { askOfCopied, closeCopied, searchLikeCopied, useCopiedItem } from './copied-item-store'
import { useItemHere, useSeenItem } from './use-item-here'

/** The copied item in the conversation. */
export function CopiedItemPanel(): React.JSX.Element | null {
  const texts = useText()
  const card = useItemHere()
  useSeenItem()

  const answerMini = useEffectEvent((wanted: CopiedItemWanted) => {
    const { id, what } = wanted
    if (what === 'ask') {
      askOfCopied(id, texts)
    } else if (what === 'wear') {
      const copied = useCopiedItem.getState().state?.card
      if (copied?.id === id) {
        // Closing the card there is how the small window says that it was kept. One that already says
        // where it is stays, and says the new place.
        const isSaid = copied.kept?.is === 'kept'
        void wearThere(copied, wanted.slot).then((done) => done && !isSaid && closeCopied(id))
      }
    } else {
      searchLikeCopied(id)
    }
  })
  useEffect(() => {
    const { poe2CopiedItem } = window.api
    const stops = [
      poe2CopiedItem.onChanged((state) => {
        const isNew = !useCopiedItem.getState().state?.card?.kept
        useCopiedItem.setState({ state })
        if (state.card && isNew) {
          keptByCopying(state.card)
        }
      }),
      poe2CopiedItem.onWanted((wanted) => answerMini(wanted))
    ]
    void poe2CopiedItem.get().then(
      (state) => useCopiedItem.setState({ state }),
      (error: unknown) => console.error('[poe2] the copied item did not answer', error)
    )
    return () => stops.forEach((stop) => stop())
  }, [])

  return card && <CopiedHere card={card} />
}
