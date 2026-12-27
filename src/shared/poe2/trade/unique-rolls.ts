import { readLine } from './trade-stats'

type Roll = { readonly low: number; readonly high: number }

export type UniqueMod = {
  /** What it may give today. With more than one, each is of another form of the unique. */
  readonly rolls: readonly Roll[]
  /** Not every form of the unique has it. */
  readonly optional: boolean
}

/** Only the mods that change from one copy to the other, by what the line says without its numbers. */
export type UniqueMods = ReadonlyMap<string, UniqueMod>

/** By `uniqueKey`. */
export type UniqueRolls = ReadonlyMap<string, UniqueMods>

export const uniqueKey = (name: string, base: string): string => `${name}\n${base}`.toLowerCase()

const ENTRY = /\[\[\n([\s\S]*?)\]\]/g
const TAGS = /\{[^}]*\}/g
const RANGE = /\((-?\d+(?:\.\d+)?)-(-?\d+(?:\.\d+)?)\)/g
/** What the file says around the mods, as "League: ..." */
const AROUND = /^[A-Z][A-Za-z ]*:|^Corrupted$/
const OLD_FORM = /(?:^|\bPre )\d+\.\d/

const mean = (numbers: readonly number[]): number =>
  numbers.reduce((sum, one) => sum + one, 0) / (numbers.length || 1)

function rollOf(line: string): { readonly shape: string; readonly roll: Roll } {
  const [first, second] = ['$1', '$2'].map((end) => readLine(line.replace(RANGE, end)))
  const ends = [mean(first!.numbers), mean(second!.numbers)]
  return { shape: first!.shape, roll: { low: Math.min(...ends), high: Math.max(...ends) } }
}

/** Which of the numbered forms are the ones that drop today. */
const formsToday = (names: readonly string[]): readonly number[] =>
  names.flatMap((name, at) => (OLD_FORM.test(name) ? [] : [at + 1]))

const numbersIn = (line: string, tag: string): readonly number[] | null =>
  new RegExp(`\\{${tag}:([\\d,]+)\\}`).exec(line)?.[1]?.split(',').map(Number) ?? null

function modsIn(lines: readonly string[]): UniqueMods {
  const named = (label: string): readonly string[] =>
    lines
      .filter((line) => line.startsWith(`${label}: `))
      .map((line) => line.slice(label.length + 2))
  const versions = formsToday(named('Version'))
  const forms = formsToday(named('Variant'))
  const implicitsAt = lines.findIndex((line) => line.startsWith('Implicits:'))
  const implicits = implicitsAt === -1 ? 0 : Number.parseInt(lines[implicitsAt]!.slice(10), 10) || 0
  /** What each form gives; 0 is what all of them have. */
  const given = new Map<string, Map<number, Roll>>()
  for (const line of lines.slice(implicitsAt === -1 ? 0 : implicitsAt + 1 + implicits)) {
    const said = line.replace(TAGS, '')
    const isToday = numbersIn(line, 'version')?.some((one) => versions.includes(one)) ?? true
    if (AROUND.test(said) || !isToday) {
      continue
    }
    const of = numbersIn(line, 'variant')?.filter((one) => forms.includes(one)) ?? [0]
    const { shape, roll } = rollOf(said)
    const rolls = given.get(shape) ?? new Map<number, Roll>()
    // The site has one number for each name, so two lines of the same mod are added up.
    for (const form of of.length === forms.length && forms.length > 0 ? [0] : of) {
      const { low, high } = rolls.get(form) ?? { low: 0, high: 0 }
      rolls.set(form, { low: low + roll.low, high: high + roll.high })
    }
    if (rolls.size > 0) {
      given.set(shape, rolls)
    }
  }
  const mods = new Map<string, UniqueMod>()
  for (const [shape, rolls] of given) {
    const { low, high } = rolls.get(0) ?? { low: 0, high: 0 }
    const own = [...rolls].flatMap(([form, one]) =>
      form === 0 ? [] : [{ low: low + one.low, high: high + one.high }]
    )
    const isOnAll = rolls.has(0) || own.length === forms.length
    const isPlainOne = own.length === 0 || (rolls.has(0) && own.length < forms.length)
    const all = isPlainOne ? [{ low, high }, ...own] : own
    if (!isOnAll || all.some((one) => one.low !== one.high || one.low !== all[0]!.low)) {
      mods.set(shape, { rolls: all, optional: !isOnAll })
    }
  }
  return mods
}

/** What changes in each unique, by the lists that come with Path of Building. One that the lists make
 *  while the engine runs is not in them, and stays without. */
export function readUniqueRolls(files: readonly string[]): UniqueRolls {
  const uniques = new Map<string, UniqueMods>()
  for (const file of files) {
    for (const [, entry = ''] of file.replaceAll('\r\n', '\n').matchAll(ENTRY)) {
      const [name = '', base = '', ...lines] = entry
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
      if (name && base && !AROUND.test(base)) {
        uniques.set(uniqueKey(name, base.replace(TAGS, '')), modsIn(lines))
      }
    }
  }
  return uniques
}
