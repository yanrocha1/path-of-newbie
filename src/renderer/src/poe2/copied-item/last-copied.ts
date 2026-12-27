import { create } from 'zustand'
import type { CopiedItemCard } from '../../../../shared/poe2/copied-item'
import { buildMark, useBuild } from '../build/current-build'
import { useLastValues } from '../last-values/last-values-store'
import { useCopiedItem } from './copied-item-store'

/** The item copied last, also after its card was closed. What was said is of the build of then, so it
 *  goes away with that build, and with the person not wanting this any more. */
export const useLastCopied = create<{ card: CopiedItemCard | null; build: string | null }>(() => ({
  card: null,
  build: null
}))

useCopiedItem.subscribe(({ state }) => {
  if (state?.card) {
    useLastCopied.setState({ card: state.card, build: buildMark(useBuild.getState()) })
  } else if (state && !state.on) {
    useLastCopied.setState({ card: null, build: null })
  }
})
useBuild.subscribe((now) => {
  const { card, build } = useLastCopied.getState()
  if (card && build !== buildMark(now) && !useCopiedItem.getState().state?.card) {
    useLastCopied.setState({ card: null, build: null })
  }
})
/** The other builds may answer after the card was closed. */
useLastValues.subscribe(({ values }) => {
  const { card } = useLastCopied.getState()
  const late = card && values.find((one) => one.card.id === card.id)?.card.serves
  if (late && !card.serves && !card.kept && !useCopiedItem.getState().state?.card) {
    useLastCopied.setState({ card: { ...card, serves: late } })
  }
})
