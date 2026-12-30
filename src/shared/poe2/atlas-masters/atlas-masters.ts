import type { AtlasText } from '../atlas/atlas-types'
import file from './masters.json'

export type MasterId = 'hilda' | 'doryani' | 'jado'
export type MasterOption = {
  /** Its own in the marks of the person: never changes, even if the list does. */
  readonly id: number
  readonly row: number
  readonly name: AtlasText
  readonly effects: { readonly en: readonly AtlasText[]; readonly pt: readonly AtlasText[] }
}
export type Master = {
  readonly id: MasterId
  readonly name: string
  /** What the game writes over the panel. */
  readonly panel: string
  readonly options: readonly MasterOption[]
}

/** Where the marks are kept, beside the trees of the Atlas of each league. */
export const MASTERS = 'masters'
/** Of whom hardly dies and runs Waystones with six modifiers. */
export const STRONG = 'strong'
export const REFUSED = 'refused'

const BASE = { hilda: 100, doryani: 200, jado: 300 } as const satisfies Record<MasterId, number>

/** The four worth taking, in order. From guides of version 1.0, not measured. */
const ORDER: Readonly<Record<MasterId, readonly number[]>> = {
  hilda: [101, 102, 108, 110],
  doryani: [201, 203, 204, 205],
  jado: [302, 307, 308, 310]
}
const STRONG_DORYANI = [203, 204, 201, 205]

const textOf = ({ text, safe }: { text: string; safe?: boolean }): AtlasText =>
  safe === true ? { text, safe } : { text }

/** In the order to free them: Hilda is the fastest. */
export const masters: readonly Master[] = (['hilda', 'doryani', 'jado'] as const).flatMap((id) =>
  file.masters
    .filter((one) => one.id === id)
    .map(({ name, panel, options }) => ({
      id,
      name,
      panel,
      options: options.map(({ number, row, name: own, effects }) => ({
        id: BASE[id] + number,
        row,
        name: textOf(own),
        effects: { en: effects.en.map(textOf), pt: effects.pt.map(textOf) }
      }))
    }))
)

export type MasterMarks = {
  readonly placed: readonly number[]
  readonly options: Readonly<Record<string, string>>
}

export function orderOf({ id, options }: Master, marks: MasterMarks): readonly MasterOption[] {
  const order = id === 'doryani' && marks.options[id] === STRONG ? STRONG_DORYANI : ORDER[id]
  return order.flatMap((wanted) => options.find((one) => one.id === wanted) ?? [])
}

export type NextOption = {
  readonly option: MasterOption
  /** Another of this row is marked: the game may not take two, so this one comes instead. */
  readonly instead: { readonly option: MasterOption | null } | null
  /** The row may still be closed. */
  readonly isFar: boolean
}

/** The first of the list the person neither has nor said that the game refused. */
export function nextOption(master: Master, marks: MasterMarks): NextOption | null {
  const order = orderOf(master, marks)
  const taken = order.filter(({ id }) => marks.placed.includes(id))
  const [option, ...later] = order.filter(
    ({ id }) => !marks.placed.includes(id) && marks.options[id] !== REFUSED
  )
  if (!option) {
    return null
  }
  const rows = new Set(taken.map(({ row }) => row))
  return {
    option,
    instead: rows.has(option.row)
      ? { option: later.find(({ row }) => !rows.has(row)) ?? null }
      : null,
    isFar: option.row > taken.length + 1
  }
}

/** The one marked last while it still has something to take, or the first that has. */
export function masterToOpen(marks: MasterMarks): Master {
  const last = masters.find(({ options }) => options.some(({ id }) => id === marks.placed.at(-1)))
  const open = masters.filter((one) => nextOption(one, marks) !== null)
  return last && open.includes(last) ? last : (open[0] ?? masters[0]!)
}
