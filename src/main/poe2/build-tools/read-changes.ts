import { MOST_OPTIONS, plainName } from '../../../shared/poe2/build-tools'
import { SWAP_LIMITS, type SwapAttribute } from '../../../shared/poe2/swap'
import type { AskedForNumbers } from './asked-for-numbers'
import { CHANGE_KINDS } from './change-kinds'
import { ToolRefused } from './tool-refused'

type ChangeKind = (typeof CHANGE_KINDS)[number]

type InAndOut = { readonly add: string; readonly remove: string }
export type BuildChange =
  | { readonly kind: 'item'; readonly slot: string; readonly text: string }
  | ({ readonly kind: 'support'; readonly skill: string } & InAndOut)
  | ({ readonly kind: 'skill' } & InAndOut)
  | { readonly kind: 'main_skill'; readonly skill: string }
  | { readonly kind: 'gem_level'; readonly skill: string; readonly value: number }
  | ({ readonly kind: 'point'; readonly attribute: SwapAttribute | null } & InAndOut)
  | { readonly kind: 'ascendancy'; readonly add: string }
  | { readonly kind: 'level' | 'penalty'; readonly value: number }

export type BuildOption = {
  readonly name: string
  /** Another build to compare with, as it is or changed; empty for the one of the call. */
  readonly build: string
  readonly changes: readonly BuildChange[]
}

const MOST_CHANGES = 20
const LONGEST_NAME = 100
const ATTRIBUTES: Readonly<Record<string, SwapAttribute>> = {
  strength: 'str',
  str: 'str',
  dexterity: 'dex',
  dex: 'dex',
  intelligence: 'int',
  int: 'int'
}

export const fieldsOf = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? Object(value) : {}

/** Some of the free AIs write a list as text. */
export function listIn(value: unknown): readonly unknown[] {
  if (typeof value !== 'string') {
    return Array.isArray(value) ? value : value && typeof value === 'object' ? [value] : []
  }
  try {
    const read: unknown = JSON.parse(value)
    return typeof read === 'string' ? [] : listIn(read)
  } catch {
    return []
  }
}

export function nameIn(value: unknown, field: string): string {
  if (value === undefined || value === null) {
    return ''
  }
  if (typeof value !== 'string' || value.length > LONGEST_NAME) {
    throw new ToolRefused(`"${field}" must be one name, up to ${LONGEST_NAME} letters.`)
  }
  return value.replace(/\s+/g, ' ').trim()
}

export function numberIn(value: unknown, field: string, least: number, most: number): number {
  const read = typeof value === 'string' && /^\s*-?\d+\s*$/.test(value) ? Number(value) : value
  if (typeof read !== 'number' || !Number.isInteger(read) || read < least || read > most) {
    throw new ToolRefused(`"${field}" must be a whole number from ${least} to ${most}.`)
  }
  return read
}

function changesIn(raw: unknown): readonly BuildChange[] {
  const fields = fieldsOf(raw)
  const kind = CHANGE_KINDS.find((one) => one === fields.kind) as ChangeKind | undefined
  if (!kind) {
    throw new ToolRefused(`Each change needs a "kind": ${CHANGE_KINDS.join(', ')}.`)
  }
  const need = (field: string): string => {
    const name = nameIn(fields[field], field)
    if (!name) {
      throw new ToolRefused(`A change of kind "${kind}" needs "${field}".`)
    }
    return name
  }
  const eachOf = (field: 'add' | 'remove'): readonly string[] => {
    const value = fields[field]
    // No name of the game has a semicolon.
    return (Array.isArray(value) ? value : typeof value === 'string' ? value.split(';') : [value])
      .map((one) => nameIn(one, field))
      .filter((name) => name !== '')
  }
  const inAndOut = (): readonly InAndOut[] => {
    const add = eachOf('add')
    const remove = eachOf('remove')
    if (add.length + remove.length === 0) {
      throw new ToolRefused(`A change of kind "${kind}" needs "add", "remove" or both.`)
    }
    return Array.from({ length: Math.max(add.length, remove.length) }, (_, at) => ({
      add: add[at] ?? '',
      remove: remove[at] ?? ''
    }))
  }
  switch (kind) {
    case 'item': {
      const { text } = fields
      if (text !== undefined && text !== null && typeof text !== 'string') {
        throw new ToolRefused('"text" must be the whole text of the item.')
      }
      if (text && text.length > SWAP_LIMITS.itemText) {
        throw new ToolRefused(`The text of an item has at most ${SWAP_LIMITS.itemText} letters.`)
      }
      return [{ kind, slot: need('slot'), text: text?.trim() ?? '' }]
    }
    case 'support': {
      const skill = need('skill')
      return inAndOut().map((names) => ({ kind, skill, ...names }))
    }
    case 'skill':
      return inAndOut().map((names) => ({ kind, ...names }))
    case 'point': {
      const said = nameIn(fields.attribute, 'attribute').toLowerCase()
      const attribute = ATTRIBUTES[said] ?? null
      if (said && !attribute) {
        throw new ToolRefused('"attribute" must be strength, dexterity or intelligence.')
      }
      return inAndOut().map((names) => ({ kind, attribute, ...names }))
    }
    case 'ascendancy':
      return [{ kind, add: need('add') }]
    case 'main_skill':
      return [{ kind, skill: need('skill') }]
    case 'gem_level':
      return [{ kind, skill: need('skill'), value: numberIn(fields.value, 'value', 1, 40) }]
    case 'level':
      return [{ kind, value: numberIn(fields.value, 'value', 1, 100) }]
    case 'penalty': {
      const { value } = fields
      // Path of Building writes it below zero, the game's players say it either way.
      const penalty = Math.abs(numberIn(value, 'value', -60, 60))
      if (penalty % 10 !== 0) {
        throw new ToolRefused('The penalty goes in steps of 10: 0, 10, 20, 30, 40, 50 or 60.')
      }
      return [{ kind, value: penalty }]
    }
  }
}

/** What the AI says the person asked for. */
export const ASKED = ['guidance', 'swap', 'numbers'] as const

/** Whether the player is to see the numbers of one build alone. */
export const isBuildWanted = (
  { show_numbers: said }: Record<string, unknown>,
  words: AskedForNumbers | null
): boolean => String(said).toLowerCase() === 'true' || words === 'see'

/** Whether the player is to see the table. Points to take swap nothing. */
export function isTableWanted(
  { asked, build }: Record<string, unknown>,
  options: readonly BuildOption[],
  words: AskedForNumbers | null
): boolean {
  const plain = (name: unknown): string => String(name || 'current').toLowerCase()
  const isSwap = options.some(
    (option) =>
      (option.build !== '' && plain(option.build) !== plain(build)) ||
      option.changes.some((change) =>
        change.kind === 'point'
          ? change.remove !== ''
          : change.kind !== 'level' && change.kind !== 'penalty'
      )
  )
  if (words === 'see' || words === 'compare' || (words === 'swap' && isSwap)) {
    return true
  }
  const said = String(asked ?? '').toLowerCase()
  if (said === 'guidance' || (words === 'points' && !isSwap)) {
    return false
  }
  // An AI that forgot to say it: a table too many is less than one that the player asked for and misses.
  return said === 'numbers' || isSwap
}

/** What to try, checked before anything is worked out. One list of changes alone is one option. */
export function optionsIn(args: Record<string, unknown>): readonly BuildOption[] {
  const written = listIn(args.options).map(fieldsOf)
  const options =
    written.length > 0 && written.every((one) => one.changes === undefined && one.kind)
      ? [{ changes: written }]
      : written.length > 0
        ? written
        : [{ name: args.name, changes: args.changes }]
  if (options.length > MOST_OPTIONS) {
    throw new ToolRefused(`At most ${MOST_OPTIONS} options in one call. Try the others after.`)
  }
  return options.map((option: Record<string, unknown>, at) => {
    const changes = listIn(option.changes).flatMap(changesIn)
    const build = nameIn(option.build, 'build')
    if (changes.length === 0 && !build) {
      throw new ToolRefused(
        'Each option needs "changes": a list such as [{"kind":"level","value":80}].'
      )
    }
    if (changes.length > MOST_CHANGES) {
      throw new ToolRefused(`At most ${MOST_CHANGES} changes in one option.`)
    }
    const name = typeof option.name === 'string' ? plainName(option.name) : ''
    return { name: name || plainName(build) || `${at + 1}`, build, changes }
  })
}
