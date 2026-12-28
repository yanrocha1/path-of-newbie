/** What may be written for each kind of value: the names of styles/poe2-theme.css and the few words
 *  that carry no look of their own. Whatever is not here is by hand. */
export type Kind = 'colour' | 'letter' | 'space' | 'corner' | 'shadow'

/** The values of the names a file gives to itself, as in `--wide: 13px`. */
export type Locals = ReadonlyMap<string, readonly string[]>

const PROPERTIES: readonly (readonly [RegExp, Kind])[] = [
  [/^(box|text)-shadow$/, 'shadow'],
  [
    /^(font(-size|-family|-weight)?|text-transform|line-height|letter-spacing|word-spacing)$/,
    'letter'
  ],
  [/^border(-\w+)*-radius$/, 'corner'],
  [/^((scroll-)?(margin|padding)(-\w+)*|(grid-)?(row-|column-)?gap)$/, 'space'],
  [
    /^(([\w-]+-)?color|background(-image)?|border(-(top|right|bottom|left|block|inline)(-start|-end)?|-image)?|outline|column-rule|fill|stroke|text-decoration|text-emphasis|-webkit-text-stroke)$/,
    'colour'
  ]
]

export const kindOf = (property: string): Kind | null =>
  PROPERTIES.find(([names]) => names.test(property.toLowerCase()))?.[1] ?? null

const NAMES: Record<Kind, RegExp> = {
  // Every other name of the theme is a colour; a gradient also stops at a measure.
  colour: /^(?!letter|title|shadow|layer|corner|cut|round|font|press|number|quick|slow)/,
  letter: /^(letter-\d|title-(\d|tight|font)|number-tight|font)$/,
  space: /^(space-\d|unit|px|press)$/,
  corner: /^(corner|round|cut|cut-big|space-0)$/,
  shadow: /^shadow-/
}

const ANYWHERE =
  'inherit initial unset revert none auto normal calc min max clamp round up down nearest'
const COLOUR_WORDS = `transparent currentcolor in srgb color-mix linear-gradient radial-gradient
  conic-gradient repeating-linear-gradient repeating-radial-gradient to at from top right bottom left
  center circle ellipse closest-side closest-corner farthest-side farthest-corner cover contain fixed
  local scroll repeat no-repeat repeat-x repeat-y border-box padding-box content-box text solid dashed
  dotted double thin medium thick underline line-through context-stroke context-fill`
const WORDS = new Set(ANYWHERE.split(' '))
const COLOUR_ONLY = new Set(COLOUR_WORDS.split(/\s+/))

const VARIABLE = /var\(\s*--([\w-]+)\s*(?:,((?:[^()]|\([^()]*\))*))?\)/g
const PIECE = /#\w+|'[^']*'|"[^"]*"|(?:\d*\.)?\d+(?:%|[a-z]+)?|-?[a-z_][\w-]*/g

/** A share, and a line of one pixel, are no measure by hand; in a gradient neither is where a
 *  stripe of it stops. Letters and shadows come whole from the theme. */
function isPlain(kind: Kind, property: string, piece: string): boolean {
  const [, size = '', unit = ''] = /^([\d.]+)(.*)$/.exec(piece) ?? []
  if (kind === 'colour') {
    return true
  }
  if (kind === 'space' || kind === 'corner') {
    return unit === '' || unit === '%' || (unit === 'px' && Number(size) <= 1)
  }
  if (property === 'text-transform') {
    return piece === 'none'
  }
  return property === 'font-weight'
    ? /^[4-7]00$/.test(piece)
    : /^(line-height|letter-spacing)$/.test(property) && /^[01]$/.test(piece)
}

export function isAllowed(
  kind: Kind,
  property: string,
  value: string,
  locals: Locals,
  depth = 0
): boolean {
  let rest = value
    .toLowerCase()
    // The four weights by the names of Tailwind: 400 to 700.
    .replace(/!important|url\([^)]*\)|var\(--font-weight-(normal|medium|(semi)?bold)\)/g, ' ')
  for (let before = ''; before !== rest;) {
    before = rest
    for (const [, name = ''] of rest.matchAll(VARIABLE)) {
      const own = name.startsWith('poe2-') ? null : (locals.get(name) ?? [])
      const known = own
        ? // Named here: as good as what it was given.
          depth < 4 &&
          own.length > 0 &&
          own.every((one) => isAllowed(kind, property, one, locals, depth + 1))
        : NAMES[kind].test(name.slice('poe2-'.length))
      if (!known) {
        return false
      }
    }
    rest = rest.replace(VARIABLE, ' $2 ')
  }
  return (rest.match(PIECE) ?? []).every((piece) =>
    /^[\d.]/.test(piece)
      ? isPlain(kind, property, piece)
      : WORDS.has(piece) || (kind === 'colour' && COLOUR_ONLY.has(piece))
  )
}
