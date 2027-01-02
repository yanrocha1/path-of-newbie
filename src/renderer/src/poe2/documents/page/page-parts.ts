import {
  sayWords,
  type DocumentTab,
  type PageDocument,
  type Piece,
  type Words
} from '../../../../../shared/poe2/documents'
import type { PageContext } from './page-context'

/** One stop of the menu on top. */
export type PagePart = {
  readonly id: string
  /** Null when it has none, or when it would tell the story. */
  readonly name: Words | null
  readonly number: number
  readonly isHidden: boolean
}

/** A short page without parts gets a menu of its own pieces from this many on. */
const PIECES_FOR_A_MENU = 3

export const isTabHidden = (
  tab: DocumentTab,
  { spoilers }: Pick<PageContext, 'spoilers'>
): boolean => tab.spoiler && !spoilers

export const partName = ({ name, number }: PagePart, { t }: Pick<PageContext, 't'>): Words =>
  name ?? [{ kind: 'text', text: t('docPart', { n: number }) }]

/** In the menu, where nothing but the whole name can be pressed. */
export const partWord = (part: PagePart, context: Pick<PageContext, 't' | 'spoilers'>): string =>
  sayWords(partName(part, context), context.spoilers ? null : context.t('docSpoiler'))

const named = (pieces: readonly Piece[]): readonly Piece[] =>
  pieces.filter(({ kind, title }) => kind !== 'aside' && title.length > 0)

export function partsOf(
  page: PageDocument,
  context: Pick<PageContext, 'spoilers'>
): readonly PagePart[] {
  if (page.tabs.length > 0) {
    return page.tabs.map((tab) => {
      const isHidden = isTabHidden(tab, context)
      return {
        id: tab.id,
        name: isHidden || tab.name.length === 0 ? null : tab.name,
        number: Number(tab.id.replace('tab-', '')),
        isHidden
      }
    })
  }
  const pieces = named(page.pieces)
  return pieces.length < PIECES_FOR_A_MENU
    ? []
    : pieces.map(({ title, spoiler }, at) => ({
        id: `piece-${at + 1}`,
        name: title,
        number: at + 1,
        isHidden: spoiler && !context.spoilers
      }))
}

/** The id of a piece that is a stop of the menu, in a page without parts. */
export function pieceIdIn(page: PageDocument, piece: Piece): string | undefined {
  const pieces = named(page.pieces)
  const at = pieces.indexOf(piece)
  return page.tabs.length === 0 && pieces.length >= PIECES_FOR_A_MENU && at !== -1
    ? `piece-${at + 1}`
    : undefined
}
