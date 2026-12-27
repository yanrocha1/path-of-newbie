import { itemShape, shapeOfLine } from '../copied-item/item-shape'
import type { Names, PortugueseItems } from '../copied-item/portuguese-data'

/** The game's names and lines in Portuguese, as the AI may write them, back in English. */
export type NamesInEnglish = {
  /** Every one it may be. */
  readonly names: (said: string) => readonly string[]
  readonly uniques: (said: string) => readonly string[]
  /** With its numbers, or with # where the line had it. */
  readonly lines: (said: string) => readonly string[]
  /** What comes in piles, in English. */
  readonly piles: ReadonlySet<string>
  /** The same, by its name in English with other capitals or as many. */
  readonly pile: (said: string) => string | null
}

/** The AI may leave an accent or a capital out. */
const plain = (text: string): string =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replaceAll(/\s+/g, ' ').trim()

const all = (names: Names): readonly string[] => Object.values(names).flat()

function finder(...lists: readonly Names[]): (said: string) => readonly string[] {
  const known = new Map<string, Set<string>>()
  for (const [said, english] of lists.flatMap((names) => Object.entries(names))) {
    const key = plain(said)
    known.set(key, new Set([...(known.get(key) ?? []), ...[english].flat()]))
  }
  return (said) => [...(known.get(plain(said)) ?? [])]
}

const HOLE = /[+-]?\{(\d)(?::\+)?\}/g

export function namesInEnglish(data: PortugueseItems): NamesInEnglish {
  const bases: Names = Object.fromEntries(
    Object.entries(data.bases).map(([said, base]) => [
      said,
      typeof base === 'string' ? base : base.map(([name]) => name)
    ])
  )
  const lines = new Map<string, { holes: readonly (number | null)[]; english: string }[]>()
  for (const [said, english] of data.lines) {
    if (english !== null) {
      const { shape, places } = itemShape(said)
      const key = plain(shape)
      const holes = places.map((one) => (typeof one === 'string' ? null : one.hole))
      lines.set(key, [...(lines.get(key) ?? []), { holes, english }])
    }
  }
  const piles = new Set(all(data.stacks))
  const spelled = new Map([...piles].map((name) => [plain(name), name]))
  return {
    pile: (said) => spelled.get(plain(said)) ?? spelled.get(plain(said).replace(/s$/, '')) ?? null,
    names: finder(bases, data.skills, data.supports, data.stacks),
    uniques: finder(data.uniques),
    piles,
    lines: (said) => {
      // "+#%" is the same place as "+10%".
      const { shape, numbers } = shapeOfLine(said.replaceAll('#', '0'))
      const asked = said.includes('#')
      const found = lines.get(plain(shape)) ?? []
      return [
        ...new Set(
          found.map(({ holes, english }) =>
            english.replace(HOLE, (_, hole: string) => {
              const at = holes.indexOf(Number(hole))
              return asked || at === -1 ? '#' : numbers[at]!
            })
          )
        )
      ]
    }
  }
}
