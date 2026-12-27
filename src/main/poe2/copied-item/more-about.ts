import type { Poe2Build } from '../../../shared/poe2/build'
import {
  isUnreadGem,
  type CopiedGemPlace,
  type CopiedItemCard
} from '../../../shared/poe2/copied-item'
import { getDefaultFloatingWorkspacePath } from '../../ipc/worktrees/floating-workspace-directory'
import { readCompanionChoices } from '../companion-folder'
import { gemInBuild } from './gem-in-build'

export type MoreAbout = {
  /** Null while the build of the person is not known. */
  readonly gemIn?: (name: string) => Promise<CopiedGemPlace | null>
  /** Whether the person wants the names of the campaign. */
  readonly showsStory?: () => Promise<boolean>
}

export const moreFrom = (buildNow: () => Promise<Poe2Build | null>): MoreAbout => ({
  gemIn: async (name) => {
    const build = await buildNow()
    return build && gemInBuild(build, name)
  },
  showsStory: async () => (await readCompanionChoices(getDefaultFloatingWorkspacePath())).spoilers
})

/** What takes a moment to know of an item that nobody wears: its card is there before it. */
export function moreAbout(desk: {
  readonly of: MoreAbout | undefined
  readonly card: () => CopiedItemCard | null
  readonly show: (card: CopiedItemCard) => void
}) {
  const failed = (error: unknown): void =>
    console.error('[poe2] no more is known of the copied item', error)
  return {
    gem({ id, head, about }: CopiedItemCard, signal: AbortSignal): void {
      const { name } = head
      if (!name || isUnreadGem(head) || (about?.type !== 'gem' && about?.type !== 'support')) {
        return
      }
      desk.of
        ?.gemIn?.(name)
        .then((gem) => {
          const card = desk.card()
          if (!signal.aborted && card?.id === id && card.about) {
            const { gem: _before, ...now } = card.about
            desk.show({ ...card, about: { ...now, ...(gem && { gem }) } })
          }
        })
        .catch(failed)
    },
    /** Hidden until it is sure that the person wants them. */
    story({ id, about }: CopiedItemCard, whole: () => CopiedItemCard): void {
      if (!about?.hidden) {
        return
      }
      desk.of
        ?.showsStory?.()
        .then((shows) => {
          const card = desk.card()
          if (shows && card?.id === id && card.about) {
            const { head, about: all, result } = whole()
            const { gem } = card.about
            desk.show({
              ...card,
              head,
              result,
              ...(all && { about: { ...all, ...(gem && { gem }) } })
            })
          }
        })
        .catch(failed)
    }
  }
}
