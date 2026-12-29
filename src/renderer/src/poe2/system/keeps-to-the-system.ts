import { isAllowed, kindOf, type Kind as Look, type Locals } from './allowed-values'

/** What a file writes by hand that has a name in styles/poe2-theme.css. */
export type Kind = Look | 'oldName'
export type Loose = { kind: Kind; line: number; found: string; instead: string }

export type Names = {
  /** Name and value of each colour of the theme written as #rrggbb. */
  colours: ReadonlyMap<string, string>
  spaces: ReadonlyMap<string, number>
  /** Names kept only for the screens of today (poe2-theme-today.css). */
  old: ReadonlySet<string>
  /** Every name that exists. */
  all: ReadonlySet<string>
}
/** What a class of Tailwind writes, or nothing for a word that is none. */
export type Utility = (word: string) => string | undefined

const DEFINED = /--poe2-([\w-]+):\s*([^;]+);/g

/** `others`: the other files, where a few old names are still born. */
export function namesOf(theme: string, today: string, others: readonly string[] = []): Names {
  const all = [...theme.matchAll(DEFINED)].map(
    ([, name = '', value = '']) => [name, value] as const
  )
  const now = new Set(all.map(([name]) => name))
  return {
    all: new Set(
      [theme, today, ...others].flatMap((text) =>
        [...text.matchAll(/--poe2-([\w-]+)['"]?\]?\s*[:,]/g)].map(([, name = '']) => name)
      )
    ),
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

/** Where the property does not tell, as in a name of the file or a pen: a colour with its numbers. */
const COLOUR =
  /#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{3,4})\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\([^)]*\)/i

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

function nearestSpace(value: string, names: Names): string {
  const [, size = '0', unit = 'px'] = /([\d.]+)([a-z]+)/.exec(value) ?? []
  const wide = Number(size) * (unit === 'px' ? 1 : 16)
  const [near] = [...names.spaces].sort(
    ([, one], [, other]) => Math.abs(one - wide) - Math.abs(other - wide)
  )
  return near ? `var(--poe2-${near[0]}), ${near[1]} px` : 'var(--poe2-space-…)'
}

function insteadOf(kind: Look, value: string, names: Names): string {
  switch (kind) {
    case 'colour':
      return nearestColour(COLOUR.exec(value)?.[0] ?? '', names)
    case 'space':
      return nearestSpace(value, names)
    case 'letter':
      return 'font: var(--poe2-letter-1 a 5) no texto, var(--poe2-title-1 a 5) no título'
    case 'corner':
      return 'var(--poe2-corner); no redondo, var(--poe2-round); no couro, var(--poe2-cut)'
    case 'shadow':
      return 'var(--poe2-shadow-words, -piece ou -window)'
  }
}

/** A whole name: one put together by the code, as in `--poe2-${tone}`, is nobody's to check here. */
const NAMED = /var\(\s*--poe2-([\w-]+)(?![\w-]|\$\{)/g

type Found = Omit<Loose, 'line' | 'found'>

function looseIn(property: string, value: string, names: Names, locals: Locals): Found[] {
  const found: Found[] = []
  const kind = kindOf(property)
  const add = (one: Look): number =>
    found.push({ kind: one, instead: insteadOf(one, value, names) })
  const unknown = [...value.matchAll(NAMED)].find(([, name = '']) => !names.all.has(name))?.[1]
  if (unknown) {
    found.push({ kind: kind ?? 'oldName', instead: `--poe2-${unknown} não existe no tema` })
  } else if (kind) {
    if (!isAllowed(kind, property, value, locals)) {
      add(kind)
    }
  } else if (value.includes('drop-shadow(')) {
    add('shadow')
  } else if (!property.includes('mask') && COLOUR.test(value)) {
    add('colour')
  }
  if (property.startsWith('--poe2-')) {
    found.push({ kind: 'oldName', instead: 'os nomes --poe2- só nascem em styles/poe2-theme.css' })
  }
  for (const [, name = ''] of value.matchAll(/var\(--poe2-([\w-]+)/g)) {
    if (names.old.has(name)) {
      found.push({ kind: 'oldName', instead: `outro nome: --poe2-${name} é só das telas antigas` })
    }
  }
  return found
}

const DECLARED = /(?<=[{;]\s*)([\w-]+)\s*:\s*([^;{}]+)(?=[;}])/g
const declared = (css: string): { at: number; property: string; value: string }[] =>
  [...css.matchAll(DECLARED)].map(({ index, 1: property = '', 2: value = '' }) => ({
    at: index,
    property,
    value: value.trim()
  }))

/** The names that style files give to themselves, with every value of each. */
export function localsOf(files: readonly string[]): Locals {
  const locals = new Map<string, string[]>()
  for (const { property, value } of files.flatMap(declared)) {
    if (property.startsWith('--') && !property.startsWith('--poe2-')) {
      locals.set(property.slice(2), [...(locals.get(property.slice(2)) ?? []), value])
    }
  }
  return locals
}

const blank = (text: string): string => text.replace(/[^\n]/g, ' ')

/** From an opening bracket to the one that closes it. */
function closedAt(code: string, from: number): number {
  let deep = 0
  for (let at = from; at < code.length; at += 1) {
    deep += '{(['.includes(code[at]!) ? 1 : '})]'.includes(code[at]!) ? -1 : 0
    if (deep === 0) {
      return at
    }
  }
  return code.length
}

const LITERAL = /'([^'\n]*)'|"([^"\n]*)"|`([^`]*)`|(?<![\w.$])(-?\d[\d.]*)(?![\w.])/g

/** What an object of styles gives to a property: every value written in it, or the whole of it when
 *  it comes from elsewhere and nobody can tell what it is. */
function writtenIn(expression: string): string[] {
  const written = [...expression.matchAll(LITERAL)].map(([, one, other, template, size]) =>
    size === undefined
      ? (one ?? other ?? template ?? '').replace(/var\(--poe2-\$\{[^}]*\}\)/g, 'inherit')
      : Number(size) === 0
        ? '0'
        : `${size}px`
  )
  return written.length > 0 ? written : ['var(--unknown)']
}

const dashed = (name: string): string =>
  name.replace(/^Webkit/, '-webkit').replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)

/** Each value by hand in a style file, or in the colours, styles and classes inside a .ts or .tsx. */
export function looseEnds(
  file: string,
  text: string,
  names: Names,
  utility: Utility = () => undefined,
  /** What the other style files give to their own names, as the shell does with `--shell-top`. */
  others: Locals = new Map()
): Loose[] {
  const bare = text.replace(/\/\*[\s\S]*?\*\//g, blank)
  const loose: Loose[] = []
  const add = (at: number, found: string, all: readonly Found[]): void => {
    const line = bare.slice(0, at).split('\n').length
    loose.push(...all.map((one) => ({ ...one, line, found: found.replace(/\s+/g, ' ') })))
  }
  const addClasses = (at: number, all: string): void => {
    for (const word of new Set(all.split(/\s+/))) {
      const kinds = new Map(
        declared(utility(word) ?? '')
          .flatMap(({ property, value }) =>
            property.startsWith('--') ? [] : looseIn(property, value, names, new Map())
          )
          .map((one) => [one.kind, one])
      )
      add(at, word, [...kinds.values()])
    }
  }
  if (file.endsWith('.css')) {
    const all = declared(bare)
    const locals = new Map([...others, ...localsOf([bare])])
    for (const { at, property, value } of all) {
      add(at, `${property}: ${value}`, looseIn(property, value, names, locals))
    }
    for (const { index, 1: classes = '' } of bare.matchAll(/@apply\s+([^;}]+)/g)) {
      addClasses(index, classes)
    }
    return loose
  }

  const code = bare.replace(/(?<=^|\s)\/\/.*$/gm, blank)
  const inStyles: (readonly [number, number])[] = []
  for (const { index, 0: opening } of code.matchAll(/\bstyle=\{|CSSProperties\s*=\s*\{/g)) {
    const from = index + opening.length - 1
    inStyles.push([from, closedAt(code, from)])
  }
  // Written apart and given by its name, whole or spread in another.
  const given = [
    ...code.matchAll(/\bstyle=\{\s*(\w+)\s*\}/g),
    ...inStyles.flatMap(([from, to]) => [...code.slice(from, to).matchAll(/\.\.\.\(?(\w+)/g)])
  ].map(([, name]) => name)
  for (const name of new Set(given)) {
    for (const { index, 0: opening } of code.matchAll(
      new RegExp(`\\bconst ${name}\\b[^={]*=\\s*\\{`, 'g')
    )) {
      const from = index + opening.length - 1
      inStyles.push([from, closedAt(code, from)])
    }
  }
  const isStyle = (at: number): boolean => inStyles.some(([from, to]) => at > from && at < to)
  const seen: (readonly [number, number])[] = []
  for (const { index, 1: name = '', 2: value = '' } of code.matchAll(
    /(?<![\w.$?'"-])([a-zA-Z]+):\s*((?:'[^'\n]*'|"[^"\n]*"|`[^`]*`|\([^()]*\)|[^,;{}\n])+)/g
  )) {
    const property = dashed(name)
    const strict = isStyle(index)
    // Away from a `style`, only a measure or a colour with its numbers is surely one.
    if (kindOf(property) && (strict || /^(-?\d|['"`][^'"`]*[\d#])/.test(value))) {
      const all = writtenIn(value).flatMap((one) => looseIn(property, one, names, new Map()))
      add(index, `${name}: ${value}`, all)
      seen.push([index, index + name.length + value.length + 2])
    }
  }
  for (const { index, 1: name = '', 2: value = '' } of code.matchAll(
    /(?<=\s)(fill|stroke|color|stopColor|floodColor)="([^"]*)"/g
  )) {
    add(index, `${name}="${value}"`, looseIn(dashed(name), value, names, new Map()))
    seen.push([index, index + name.length + value.length + 3])
  }
  for (const { index, 1: name = '', 2: value = '' } of code.matchAll(
    /\.(fillStyle|strokeStyle|shadowColor)\s*=\s*'([^']*)'/g
  )) {
    add(index, `${name} = ${value}`, looseIn('color', value, names, new Map()))
    seen.push([index, index + name.length + value.length + 6])
  }
  for (const match of code.matchAll(/(['"`])((?:(?!\1)[^\\])*)\1/g)) {
    const words = match[2] ?? ''
    // A lone word may be anything where no class is asked for.
    const isClass = /class(Name)?=\{?\s*$/.test(
      code.slice(Math.max(0, match.index - 20), match.index)
    )
    if (isClass || /^[\w\s:/.[\]()%#&>*!,-]+$/.test(words)) {
      addClasses(
        match.index,
        words
          .split(/\s+/)
          .filter((word) => isClass || /[-:[]/.test(word))
          .join(' ')
      )
    }
    const [colour] = COLOUR.exec(words) ?? []
    const isSeen = seen.some(([from, to]) => match.index >= from && match.index < to)
    if (colour && !isSeen && !words.includes('\n') && !/^#\d{3,}$/.test(words)) {
      add(match.index, match[0], [{ kind: 'colour', instead: nearestColour(colour, names) }])
    }
  }
  return loose
}

export const count = (loose: readonly Loose[]): Partial<Record<Kind, number>> =>
  loose.reduce<Partial<Record<Kind, number>>>(
    (sum, { kind }) => ({ ...sum, [kind]: (sum[kind] ?? 0) + 1 }),
    {}
  )
