import type { DocumentNews, KeptDocument } from '../../../shared/poe2/documents'
import { BoundedMap } from '../../../shared/collections/bounded-map'
import { asData } from '../game-files/file-tools'
import type { FileAnswer } from '../game-files/game-files'
import { answersToTheAi, no } from './answers-to-the-ai'
import { askedOfDocuments, speaksOf } from './asked-of-documents'
import { newAnswer, type Answer } from './document-place'
import { inSight, keyOf, lineOf, markOf, titlesOf, titleWords } from './document-titles'
import { picturesOf, type AttachedPicture } from './keep-pictures'
import { isGone, type DocumentsShelf, type ShelfDocument, type Shelved } from './documents-shelf'
import { readAsked } from './read-asked'

const MOST_GONE = 300
/** How long until what the disk did not take is tried again, each time twice as long. */
const TRY_AGAIN_MS = 1000
const TRY_AGAIN_MOST_MS = 60_000

const toWindow = ({ id, text, state, madeAt, before, pictures }: ShelfDocument): KeptDocument => ({
  id,
  text,
  state,
  madeAt,
  ...(pictures && { pictures }),
  ...(before && { undo: { stamps: before.stamps, isNew: before.text === null } })
})

/** The pages the AI makes for the person. Every change goes through here, one at a time: two
 *  conversations that write at once never lose what the other wrote. */
export function documentsDesk(of: {
  readonly shelf: DocumentsShelf
  readonly spoilers: () => Promise<boolean>
  readonly tell: (news: DocumentNews) => void
  readonly now?: () => Date
  /** Without it no picture of the person goes into a page. */
  readonly picture?: AttachedPicture
}) {
  const { shelf, tell, now = () => new Date(), picture = async () => null } = of
  let kept: Map<string, Shelved> | null = null
  let last: Promise<unknown> = Promise.resolve()
  const answers = new BoundedMap<string, Answer>({ maxEntries: 200 })
  /** They began before the person asked to be forgotten, and may still have a page on the way. */
  const forgotten = new Set<string>()
  /** Changed here and not yet on the disk. */
  const behind = new Set<string>()

  const inTurn = <T>(work: (all: Map<string, Shelved>) => Promise<T>): Promise<T> => {
    const turn = last.then(async () => {
      if (kept === null) {
        const read = new Map((await shelf.all()).map((one) => [one.id, one]))
        kept = read
        await settleOpened(read)
      }
      return work(kept)
    })
    last = turn.catch(() => undefined)
    return turn
  }
  const put = async (all: Map<string, Shelved>, one: Shelved): Promise<void> => {
    await shelf.put(one)
    all.set(one.id, one)
    behind.delete(one.id)
  }
  /** The file may only be held by another program: one the person asked back would leave for good when
   *  the app opens again. */
  const tryAgain = (wait: number): void => {
    const timer = setTimeout(() => {
      void inTurn(async (all) => {
        for (const id of behind) {
          const one = all.get(id)
          await (one ? put(all, one) : Promise.resolve()).catch(() => undefined)
        }
        if (behind.size > 0) {
          tryAgain(Math.min(wait * 2, TRY_AGAIN_MOST_MS))
        }
      }).catch(() => undefined)
    }, wait)
    timer.unref()
  }
  /** What the app already knows of it counts, also when the disk is full. */
  const putOrKnow = async (all: Map<string, Shelved>, one: ShelfDocument): Promise<void> => {
    all.set(one.id, one)
    await shelf.put(one).catch((error: unknown) => {
      console.error('[poe2] a document is not on the disk yet', error)
      if (behind.size === 0) {
        tryAgain(TRY_AGAIN_MS)
      }
      behind.add(one.id)
    })
  }
  const erase = async (all: Map<string, Shelved>, one: ShelfDocument): Promise<void> => {
    const { id, text } = one
    const gone = {
      id,
      gone: true,
      madeAt: now().toISOString(),
      was: markOf(keyOf(titleWords(text)))
    } as const
    // First, so that a copy held by another program leaves the page still to go, and it is tried again.
    await shelf.eraseCopies(id)
    try {
      await put(all, gone)
    } catch {
      // A full disk takes no mark of it, and still lets it go.
      await shelf.drop(id)
      all.set(id, gone)
      behind.delete(id)
    }
  }
  /** One that does not go now never keeps the others from opening. */
  const eraseLeaving = async (all: Map<string, Shelved>): Promise<void> => {
    for (const one of all.values()) {
      if (!isGone(one) && one.leaving) {
        await erase(all, one).catch((error: unknown) => {
          console.error('[poe2] a document was not erased', error)
        })
      }
    }
  }

  /** What the app was in the middle of when it closed. */
  async function settleOpened(all: Map<string, Shelved>): Promise<void> {
    await eraseLeaving(all)
    for (const one of all.values()) {
      if (!isGone(one) && one.state === 'making') {
        await putOrKnow(all, { ...one, state: 'failed' })
      }
    }
  }

  const answerOf = (chat: string): Answer => {
    const answer = answers.get(chat) ?? newAnswer()
    answers.set(chat, answer)
    return answer
  }

  const { list, read, write, remove } = answersToTheAi({
    spoilers: of.spoilers,
    put,
    told: (one) => tell({ told: toWindow(one) }),
    left: (id) => tell({ left: id }),
    picture,
    now
  })

  const settle = (chat: string, wasCut: boolean): Promise<void> =>
    inTurn(async (all) => {
      const wrote = answers.get(chat)?.wrote ?? new Map<string, number>()
      for (const one of all.values()) {
        if (isGone(one) || one.chat !== chat) {
          continue
        }
        // It came in parts and none said that it was the last.
        const inDoubt = wasCut && one.state === 'ready' && (wrote.get(one.id) ?? 0) > 1
        if (one.state === 'making' || inDoubt) {
          const stopped: ShelfDocument = { ...one, state: 'failed' }
          await putOrKnow(all, stopped)
          tell({ told: toWindow(stopped) })
        }
      }
      // Until the person speaks again, one page taken out is still the one they asked for.
      answers.set(chat, { ...answerOf(chat), wrote: new Map() })
    })
  const known = (all: Map<string, Shelved>, id: string): ShelfDocument | null => {
    const one = all.get(id)
    return one && !isGone(one) ? one : null
  }

  return {
    run: async (args: unknown, chat: string): Promise<FileAnswer> => {
      const asked = readAsked(args)
      if (!asked) {
        return no('"action" is one of: list, read, write, remove.')
      }
      if (forgotten.has(chat)) {
        return no('This conversation is over: the player asked to be forgotten.')
      }
      try {
        return await inTurn((all) => {
          switch (asked.action) {
            case 'list':
              return list(all)
            case 'read':
              return read(all, asked)
            case 'write':
              return write(all, asked, chat, answerOf(chat))
            case 'remove':
              return remove(all, asked, chat, answerOf(chat))
          }
        })
      } catch (error) {
        console.error('[poe2] the documents did not answer', error)
        return no('The pages did not open now. Say so in one short sentence.')
      }
    },

    /** The person sent a message: what it asks counts for the answer to it, and for no other. What goes
     *  ahead of it, when it speaks of a page, spares the AI from looking for it. */
    personSays: async (chat: string, words: string): Promise<string | null> => {
      try {
        await settle(chat, false)
      } finally {
        // Also when the pages did not open: what the last message asked is over.
        answers.set(chat, newAnswer(askedOfDocuments(words)))
      }
      const spoken = await inTurn(async (all) =>
        inSight(all).filter(({ text }) => speaksOf(words, titlesOf(text)))
      )
      if (spoken.length === 0 || spoken.length > 5) {
        return null
      }
      const spoilers = await of.spoilers()
      return [
        '[From the app] The player speaks of these pages of "documents". To change one, or to go on with one that stopped halfway: read it, then write with its id only the parts asked or missing. Never make another.',
        asData(spoken.map((one) => lineOf(one, spoilers)))
      ].join('\n')
    },
    /** The answer ended, well or not: what was still coming stays with what arrived. */
    answerEnded: (chat: string, well: boolean): Promise<void> => settle(chat, !well),

    // The window's own. An id that is not there changes nothing.
    get: (): Promise<readonly KeptDocument[]> =>
      inTurn(async (all) => {
        // This window did not see them leave, so nothing in it would end their time.
        await eraseLeaving(all)
        return inSight(all).map(toWindow)
      }),
    leave: (id: string): Promise<void> =>
      inTurn(async (all) => {
        const one = known(all, id)
        if (one) {
          await put(all, { ...one, leaving: true })
        }
      }),
    comeBack: (id: string): Promise<void> =>
      inTurn(async (all) => {
        const one = known(all, id)
        if (one) {
          await putOrKnow(all, { ...one, leaving: undefined })
        }
      }),
    undo: (id: string): Promise<void> =>
      inTurn(async (all) => {
        const one = known(all, id)
        // A new page goes by `leave`, which has a way back of its own.
        if (one?.before && one.before.text !== null && one.state !== 'making') {
          const back: ShelfDocument = {
            ...one,
            text: one.before.text,
            state: 'ready',
            before: undefined,
            ...(one.pictures && { pictures: picturesOf(one.pictures, [one.before.text]) })
          }
          await put(all, back)
          tell({ told: toWindow(back) })
        }
      }),
    erase: (id: string): Promise<void> =>
      inTurn(async (all) => {
        const one = known(all, id)
        if (one) {
          await erase(all, one)
        }
        const gone = [...all.values()].filter(isGone)
        const old = gone.toSorted((a, b) => b.madeAt.localeCompare(a.madeAt)).slice(MOST_GONE)
        for (const each of old) {
          await shelf.drop(each.id)
          all.delete(each.id)
        }
      }),
    forget: (): Promise<boolean> =>
      inTurn(async (all) => {
        for (const chat of answers.keys()) {
          forgotten.add(chat)
        }
        await shelf.forget()
        all.clear()
        behind.clear()
        return true
      })
  }
}
export type DocumentsDesk = ReturnType<typeof documentsDesk>
