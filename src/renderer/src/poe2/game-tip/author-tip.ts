import type { Poe2Texts } from '../i18n/texts'
import { textLine, type TipView } from './tip-view'

/** The author's words come first in the hint, under a title that says whose they are. */
export function withAuthor(
  view: TipView,
  author: readonly string[] | undefined,
  { t }: Pick<Poe2Texts, 't'>
): TipView {
  return author?.length
    ? {
        ...view,
        sections: [
          [
            { kind: 'head', text: t('authorTip') },
            ...author.map((text) => textLine(text, 'author'))
          ],
          ...view.sections
        ]
      }
    : view
}

/** Read from the hint itself, so it is also known in the window that only gets that. */
export const isAuthored = (view: TipView | null): boolean =>
  view?.sections[0]?.some((line) => line.kind === 'text' && line.look === 'author') ?? false
