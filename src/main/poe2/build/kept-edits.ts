import type { BuildSelection } from '../../../shared/poe2/build'
import { withCharacter, withEntry, type KeptEntry, type KeptList } from './kept-list'
import type { KeptShelf } from './kept-shelf'

/** What the person says of the builds they keep. No build itself changes. */
export class KeptEdits {
  constructor(
    private readonly deps: {
      readonly shelf: KeptShelf
      readonly ready: () => Promise<unknown>
      /** One write at a time, with those of the builds. */
      readonly inTurn: (task: () => Promise<void>) => Promise<void>
      readonly tell: () => Promise<void>
      /** To who works out the numbers of the one on the screens. */
      readonly tellShown: () => Promise<void>
    }
  ) {}

  /** The stage the person looks at, of the build that came at this moment. */
  async keepStage(importedAt: string, stage: BuildSelection | null): Promise<void> {
    await this.changeOf(importedAt, { stage })
  }

  /** The points the person marked by hand in the build that came at this moment. */
  async keepMarked(importedAt: string, marked: KeptEntry['marked']): Promise<void> {
    await this.changeOf(importedAt, { marked })
  }

  /** What they read in the game of each set of weapons, there too. */
  async keepRooms(importedAt: string, rooms: KeptEntry['rooms']): Promise<void> {
    await this.changeOf(importedAt, { rooms })
  }

  /** How they play it, for what the engine only estimates: the numbers change, and no build does. */
  async keepPace(importedAt: string, herald: KeptEntry['herald']): Promise<void> {
    if (await this.changeOf(importedAt, { herald })) {
      await this.deps.tellShown()
    }
  }

  async rename(id: string, label: string): Promise<void> {
    await this.changeList((list) =>
      this.deps.shelf.cards.has(id) ? withEntry(list, id, { label }) : null
    )
  }

  /** Says which build a character of the game is of; null for none of those there are now. */
  async linkCharacter(character: string, id: string | null): Promise<void> {
    await this.changeList((list) =>
      id === null || this.deps.shelf.cards.has(id) ? withCharacter(list, character, id) : null
    )
  }

  private changeOf(importedAt: string, change: Partial<KeptEntry>): Promise<boolean> {
    return this.changeList(async (list) => {
      const found = (await this.deps.shelf.known()).find((one) => one.importedAt === importedAt)
      return found ? withEntry(list, found.id, change) : null
    })
  }

  private async changeList(
    change: (list: KeptList) => KeptList | null | Promise<KeptList | null>
  ): Promise<boolean> {
    await this.deps.ready()
    let isChanged = false
    await this.deps.inTurn(async () => {
      const list = await change(this.deps.shelf.list)
      isChanged = list !== null && JSON.stringify(list) !== JSON.stringify(this.deps.shelf.list)
      if (list && isChanged) {
        await this.deps.shelf.keep(list)
      }
    })
    if (isChanged) {
      await this.deps.tell()
    }
    return isChanged
  }
}
