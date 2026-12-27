import type { CopiedItemCard } from '../../../shared/poe2/copied-item'
import type { GlanceView } from '../../../shared/poe2/windows/glance'

let shown: Pick<GlanceView, 'copied' | 'lastCopied'> = { copied: null, lastCopied: null }

/** The item copied last, in the windows beside the app's. */
export const copiedShown = {
  now: (): typeof shown => shown,
  take(card: CopiedItemCard | null): void {
    // The second screen goes on showing it after its card was closed.
    shown = { copied: card, lastCopied: card ?? shown.lastCopied }
  },
  /** Tells of it only when that one is still shown there. */
  served({ id, serves }: CopiedItemCard, tell: () => void): void {
    const { lastCopied } = shown
    if (serves && lastCopied?.id === id && !lastCopied.kept) {
      shown = { ...shown, lastCopied: { ...lastCopied, serves } }
      tell()
    }
  }
}
