/** What a file writes by hand that has a name in styles/poe2-theme.css. */
export type Kind = 'colour' | 'letter' | 'space' | 'corner' | 'shadow' | 'oldName'
export type Loose = { kind: Kind; line: number; found: string; instead: string }

export type Names = {
  /** Name and value of each colour of the theme written as #rrggbb. */
  colours: ReadonlyMap<string, string>
  spaces: ReadonlyMap<string, number>
  /** Names kept only for the screens of today (poe2-theme-today.css). */
  old: ReadonlySet<string>
}

const DEFINED = /--poe2-([\w-]+):\s*([^;]+);/g

export function namesOf(theme: string, today: string): Names {
  const all = [...theme.matchAll(DEFINED)].map(
    ([, name = '', value = '']) => [name, value] as const
  )
  const now = new Set(all.map(([name]) => name))
  return {
    colours: new Map(all.filter(([, value]) => /^#[\da-f]{6}$/i.test(value))),
    spaces: new Map(
      all
        .filter(([name]) => name.startsWith('space-'))
        .map(([name, value]) => [name, 16 * Number(/\* ([\d.]+)/.exec(value)?.[1])])
    ),
    old: new Set(
      [...today.matchAll(DEFINED)].map(([, name = '']) => name).filter((name) => !now.has(name))
    )
  }
}

const COLOUR =
  /#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{3,4})\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\([^)]*\)|(?<![\w-])(?:white|black|red|green|blue|orange|yellow|gold|gray|grey|brown|purple)(?![\w-])/i
const COLOURS = new RegExp(COLOUR.source, 'gi')
const LENGTH = /(?<![\w.-])-?(\d*\.?\d+)(px|rem|em|ch|vw|vh|cqw|cqi)\b/g

const channels = (hex: string): number[] => {
  const digits = hex.slice(1)
  const wide = digits.length < 6 ? digits.replace(/./g, '$&$&') : digits
  return [0, 2, 4].map((at) => Number.parseInt(wide.slice(at, at + 2), 16))
}

function nearestColour(found: string, names: Names): string {
  const rest = 'a cor pelo papel dela, em styles/poe2-theme.css'
  if (!found.startsWith('#')) {
    return rest
  }
  const own = channels(found)
  const away = (hex: string): number =>
    channels(hex).reduce((sum, value, at) => sum + (value - (own[at] ?? 0)) ** 2, 0)
  const [near] = [...names.colours].sort(([, one], [, other]) => away(one) - away(other))
  return near ? `${rest}; a mais parecida é var(--poe2-${near[0]})` : rest
}

function nearestSpace(size: number, names: Names): string {
  const [near] = [...names.spaces].sort(
    ([, one], [, other]) => Math.abs(one - size) - Math.abs(other - size)
  )
  return near ? `var(--poe2-${near[0]}), ${near[1]} px` : 'var(--poe2-space-…)'
}

const withoutNames = (value: string): string => value.replace(/var\([^()]*\)/g, '')

/** The size of a length by hand; a line of one pixel is not a space. */
function lengthIn(value: string): number | null {
  for (const [, size = '0', unit] of withoutNames(value).matchAll(LENGTH)) {
    const wide = Number(size) * (unit === 'px' ? 1 : 16)
    if (wide > 1) {
      return wide
    }
  }
  return null
}

function looseIn(property: string, value: string, names: Names): Omit<Loose, 'line' | 'found'>[] {
  const found: Omit<Loose, 'line' | 'found'>[] = []
  if (!property.includes('mask')) {
    for (const [colour] of value.matchAll(COLOURS)) {
      found.push({ kind: 'colour', instead: nearestColour(colour, names) })
    }
  }
  if (/^(font|font-size)$/.test(property) && !/^(inherit|unset)$/.test(value)) {
    if (!/^var\(--poe2-(letter|title)-\d\)$/.test(value)) {
      found.push({
        kind: 'letter',
        instead: 'font: var(--poe2-letter-1 a 5) no texto, var(--poe2-title-1 a 5) no título'
      })
    }
  }
  if (/^((margin|padding)(-\w+)*|(row-|column-)?gap)$/.test(property)) {
    const size = lengthIn(value)
    if (size !== null) {
      found.push({ kind: 'space', instead: nearestSpace(size, names) })
    }
  }
  if (/^border(-\w+)*-radius$/.test(property) && lengthIn(value) !== null) {
    found.push({
      kind: 'corner',
      instead: 'var(--poe2-corner); no redondo, var(--poe2-round); no couro, var(--poe2-cut)'
    })
  }
  const shadow = /^(box|text)-shadow$/.test(property) || value.includes('drop-shadow(')
  if (shadow && /\d/.test(withoutNames(value)) && !/^(none|0)$/.test(value)) {
    found.push({ kind: 'shadow', instead: 'var(--poe2-shadow-words, -piece ou -window)' })
  }
  for (const [, name = ''] of value.matchAll(/var\(--poe2-([\w-]+)/g)) {
    if (names.old.has(name)) {
      found.push({ kind: 'oldName', instead: `outro nome: --poe2-${name} é só das telas antigas` })
    }
  }
  return found
}

const blank = (text: string): string => text.replace(/[^\n]/g, ' ')

/** Each value by hand in a style file, or in the colours and styles inside a .ts or .tsx. */
export function looseEnds(file: string, text: string, names: Names): Loose[] {
  const bare = text.replace(/\/\*[\s\S]*?\*\//g, blank)
  const loose: Loose[] = []
  const add = (at: number, found: string, all: Omit<Loose, 'line' | 'found'>[]): void => {
    const line = bare.slice(0, at).split('\n').length
    loose.push(...all.map((one) => ({ ...one, line, found: found.replace(/\s+/g, ' ') })))
  }
  if (file.endsWith('.css')) {
    for (const match of bare.matchAll(/(?<=[{;]\s*)([\w-]+)\s*:\s*([^;{}]+)(?=[;}])/g)) {
      const [whole, property = '', value = ''] = match
      add(match.index, whole, looseIn(property, value.trim(), names))
    }
    return loose
  }
  const code = bare.replace(/(?<=^|\s)\/\/.*$/gm, blank)
  for (const match of code.matchAll(/(['"`])((?:(?!\1)[^\n\\])*)\1/g)) {
    const [colour] = COLOUR.exec(match[2] ?? '') ?? []
    // A word such as "green" may be anything; in code only a written value is a colour.
    if (colour && /^#|\(/.test(colour) && !/^#\d{3,}$/.test(match[2] ?? '')) {
      add(match.index, match[0], [{ kind: 'colour', instead: nearestColour(colour, names) }])
    }
  }
  const styles =
    /\b(fontSize|padding|margin|gap|borderRadius|boxShadow)(?:Top|Left|Right|Bottom)?:\s*(\d+|'[^']*')/g
  for (const match of code.matchAll(styles)) {
    const [whole, name = '', written = ''] = match
    const value = /^\d+$/.test(written) ? `${written}px` : written.slice(1, -1)
    const property = name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)
    add(match.index, whole, value === '0px' ? [] : looseIn(property, value, names))
  }
  return loose
}

export const count = (loose: readonly Loose[]): Partial<Record<Kind, number>> =>
  loose.reduce<Partial<Record<Kind, number>>>(
    (sum, { kind }) => ({ ...sum, [kind]: (sum[kind] ?? 0) + 1 }),
    {}
  )
