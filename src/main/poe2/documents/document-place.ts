import { speaksOf, type AskedOfDocuments } from './asked-of-documents'
import { find, keyOf, markOf, titlesOf, titleWords } from './document-titles'
import { isGone, type ShelfDocument, type Shelved } from './documents-shelf'
import type { Asked } from './read-asked'

/** What one conversation did since the person's last message. */
export type Answer = {
  readonly asked: AskedOfDocuments
  /** The pages it wrote in, with how many times. */
  readonly wrote: Map<string, number>
  /** Already told that a page of this title is there: whoever insists means that one. */
  readonly told: Set<string>
  removed: boolean
}

export const NOBODY_ASKED: AskedOfDocuments = { remove: null, makes: false, words: '' }
export const newAnswer = (asked = NOBODY_ASKED): Answer => ({
  asked,
  wrote: new Map(),
  told: new Set(),
  removed: false
})

export const DELETED =
  'The player deleted that page: do not write it again. Say so in one short sentence and stop, unless they ask for a new one.'

const DELETED_BEFORE =
  'NOT KEPT YET: the player deleted a page with this title. If they asked for it again in their last message, write it again now and it is kept. If not, leave it out.'

export type Place = { readonly into: ShelfDocument | null } | { readonly refused: string }

/** Where the text goes: a page there is, or a new one (null). */
export function placeFor(
  all: Map<string, Shelved>,
  { id, text }: Asked,
  chat: string,
  answer: Answer
): Place {
  const named = id === '' ? null : find(all, id)
  if (named) {
    return isGone(named) ? { refused: DELETED } : { into: named }
  }
  const key = keyOf(titleWords(text))
  const mine = [...answer.wrote.keys()].flatMap((one) => {
    const found = all.get(one)
    return found && !isGone(found) ? [found] : []
  })
  if (key === '') {
    // The next part, without its id: of the only page this answer is making.
    const making = mine.filter(({ state }) => state === 'making')
    const only = making.length > 0 ? making : mine
    if (only.length === 1) {
      return { into: only[0]! }
    }
    return [...answer.wrote.keys()].some((one) => isGone(all.get(one)!))
      ? { refused: DELETED }
      : {
          refused:
            id === ''
              ? 'NOT KEPT: a new page begins with "[pagina] Title"; a part of one that is there needs its id.'
              : 'NOT KEPT: there is no page with that id. Call this tool empty to see them.'
        }
  }
  const same = [...all.values()].find(
    (one): one is ShelfDocument => !isGone(one) && keyOf(titleWords(one.text)) === key
  )
  if (!same) {
    const mark = markOf(key)
    const deleted = [...all.values()].filter((one) => isGone(one) && one.was === mark)
    // Who asked for it and took it out while it came did not ask for it twice.
    const isOfThis = answer.told.has(mark) || deleted.some((one) => answer.wrote.has(one.id))
    if (deleted.length === 0) {
      return { into: null }
    }
    const again = `again ${mark}`
    if (isOfThis || (!answer.asked.makes && !answer.told.has(again))) {
      answer.told.add(again)
      return { refused: isOfThis ? DELETED : DELETED_BEFORE }
    }
    return { into: null }
  }
  if (answer.wrote.has(same.id)) {
    return { into: same }
  }
  if (same.leaving) {
    return { refused: DELETED }
  }
  if (same.state === 'making' && same.chat !== chat) {
    return {
      refused:
        'NOT KEPT: another conversation is making a page with this title now. Say so in one short sentence.'
    }
  }
  if (speaksOf(answer.asked.words, titlesOf(same.text)) || answer.told.has(same.id)) {
    return { into: same }
  }
  answer.told.add(same.id)
  return {
    refused: `NOT KEPT YET: there is already a page with this title, ${same.id}. To change it, write with that id only the parts asked. For another subject, use another title.`
  }
}
