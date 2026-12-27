import { createHash } from 'node:crypto'
import { fold, readDocument, sayWords, type Words } from '../../../shared/poe2/documents'
import { isGone, type ShelfDocument, type Shelved } from './documents-shelf'

const HIDDEN = '…'

/** Written back as the AI writes it, to hide the same words wherever the title goes. */
export const asMarked = (words: Words): string =>
  words
    .map((span) => (span.kind === 'spoiler' ? `||${sayWords(span.spans, null)}||` : span.text))
    .join('')
    .trim()

export const titleWords = (text: string): Words => readDocument(`${text}\n`, true).page?.title ?? []
export const keyOf = (title: Words): string => fold(sayWords(title, null))
export const markOf = (key: string): string =>
  createHash('sha256').update(key).digest('hex').slice(0, 16)

export const shownTitle = (text: string, spoilers: boolean): string =>
  sayWords(titleWords(text), spoilers ? null : HIDDEN) || 'no title'
export const titlesOf = (text: string): readonly string[] => {
  const title = titleWords(text)
  return [sayWords(title, null), sayWords(title, HIDDEN), sayWords(title, 'spoiler')]
}
export const lineOf = (one: ShelfDocument, spoilers: boolean): string =>
  [
    one.id,
    `"${shownTitle(one.text, spoilers)}"`,
    readDocument(one.text, true).page?.subject ?? 'other',
    one.madeAt.slice(0, 10),
    ...(one.state === 'failed' ? ['STOPPED HALFWAY'] : one.state === 'making' ? ['being made'] : [])
  ].join(' | ')

export const inSight = (all: Map<string, Shelved>): ShelfDocument[] =>
  [...all.values()]
    .filter((one): one is ShelfDocument => !isGone(one) && !one.leaving)
    .toSorted((one, other) => other.madeAt.localeCompare(one.madeAt))

/** By its id or, as small AIs do, by its title. */
export function find(all: Map<string, Shelved>, written: string): Shelved | null {
  const id = /doc-[0-9a-f]{8}/.exec(written.toLowerCase())?.[0]
  const byId = id === undefined ? undefined : all.get(id)
  const key = fold(written)
  return (
    byId ??
    (key === ''
      ? null
      : (inSight(all).find(({ text }) => titlesOf(text).some((title) => fold(title) === key)) ??
        null))
  )
}
