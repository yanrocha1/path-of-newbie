import { useEffect } from 'react'
import type { CopiedItemWanted } from '../../../../shared/poe2/copied-item'
import { keptByCopying } from '../live/own-pieces-store'
import { CopiedHere } from './CopiedHere'
import { searchLikeCopied, useCopiedItem } from './copied-item-store'
import { useItemHere, useSeenItem } from './use-item-here'

/** The copied item in the conversation. */
export function CopiedItemPanel(): React.JSX.Element | null {
  const card = useItemHere()
  useSeenItem()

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
      poe2CopiedItem.onWanted(({ id }: CopiedItemWanted) => searchLikeCopied(id))
    ]
    void poe2CopiedItem.get().then(
      (state) => useCopiedItem.setState({ state }),
      (error: unknown) => console.error('[poe2] the copied item did not answer', error)
    )
    return () => stops.forEach((stop) => stop())
  }, [])

  return card && <CopiedHere card={card} />
}
