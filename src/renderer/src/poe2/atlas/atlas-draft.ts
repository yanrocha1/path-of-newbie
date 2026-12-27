import {
  pathTo,
  pointsUsed,
  withoutPoint,
  type AtlasText,
  type AtlasTree
} from '../../../../shared/poe2/atlas'

/** Why a touched point did not enter. `short` is how many points are missing. */
export type DraftRefusal =
  | { readonly why: 'placed' | 'path' }
  | { readonly why: 'points'; readonly short: number }

export type AtlasDraft = {
  /** What the person wrote; null while the plan's own name was not touched. */
  name: AtlasText | null
  steps: readonly number[]
  refused?: DraftRefusal
}

const wordsOf = (text: string): string[] =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .match(/[\p{L}\p{N}]+/gu) ?? []

/** Whether the text still has a word of the other, or `letters` of one in a row. */
function hasPieceOf(text: string, other: string, letters: number): boolean {
  const written = wordsOf(text)
  return wordsOf(other).some((word) =>
    word.length < letters
      ? word.length >= 3 && written.includes(word)
      : Array.from({ length: word.length - letters + 1 }, (_, at) =>
          word.slice(at, at + letters)
        ).some((piece) => written.some((one) => one.includes(piece)))
  )
}

/** Whether the text was written in place of the one before, of which almost nothing stayed. */
function isWrittenOver(text: string, before: string): boolean {
  const most = Math.min(text.length, before.length)
  let start = 0
  while (start < most && text[start] === before[start]) {
    start += 1
  }
  let end = 0
  while (end < most - start && text.at(-1 - end) === before.at(-1 - end)) {
    end += 1
  }
  return start + end < Math.min(text.length, 4)
}

/**
 * What the person writes in the name's field. Written in place of a hidden name it is theirs, and
 * stays when the spoilers go; what still has a piece of the hidden one (`plan`) hides with it.
 */
export function writtenName(
  text: string,
  over: AtlasText | null | undefined,
  plan: AtlasText | undefined,
  spoilers: boolean
): AtlasText {
  const hidden = plan?.text && plan.safe !== true ? plan.text : ''
  if (!hidden) {
    return { text, safe: true }
  }
  // Without the spoilers the field never showed it: only undoing can bring it back, whole.
  if (!spoilers) {
    return wordsOf(text).join(' ').includes(wordsOf(hidden).join(' '))
      ? { text }
      : { text, safe: true }
  }
  // Fewer letters are enough while it may only be the hidden name with a part taken out.
  const isOwn = over?.safe === true || isWrittenOver(text, over?.text ?? '')
  return hasPieceOf(text, hidden, isOwn ? 4 : 3) ? { text } : { text, safe: true }
}

/**
 * A point outside the route comes with the way to it; one inside leaves with what only it held. The
 * points already placed hold the others, and count in the total.
 */
export function toggledDraft(
  tree: AtlasTree,
  { name, steps }: AtlasDraft,
  id: number,
  placed: readonly number[]
): AtlasDraft {
  if (steps.includes(id)) {
    return { name, steps: withoutPoint(tree, steps, id, placed) }
  }
  const way = pathTo(tree, [...placed, ...steps], id)
  if (!way || way.length === 0) {
    return { name, steps, refused: { why: way ? 'placed' : 'path' } }
  }
  const more = [...steps, ...way]
  const short = pointsUsed(tree, [...placed, ...more]) - tree.points
  return short > 0 ? { name, steps, refused: { why: 'points', short } } : { name, steps: more }
}
