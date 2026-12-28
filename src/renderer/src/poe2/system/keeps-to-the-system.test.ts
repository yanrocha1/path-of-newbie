import { globSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { compile } from 'tailwindcss'
import { describe, expect, it } from 'vitest'
import { contrast } from './catalogue/measure'
import { count, localsOf, looseEnds, namesOf, type Kind } from './keeps-to-the-system'

const ROOT = path.resolve(import.meta.dirname, '..')
const DEBT = path.join(import.meta.dirname, 'debt.json')
const read = (file: string): string =>
  readFileSync(path.join(ROOT, file), 'utf8').replaceAll('\r\n', '\n')

const theme = read('styles/poe2-theme.css')
const KINDS: Record<Kind, string> = {
  colour: 'cor',
  letter: 'letra',
  space: 'espaço',
  corner: 'canto',
  shadow: 'sombra',
  oldName: 'nome antigo'
}
type Debt = Record<string, Partial<Record<Kind, number>>>

const files = globSync('**/*.{css,ts,tsx}', { cwd: ROOT })
  .map((file) => file.replaceAll('\\', '/'))
  .filter(
    (file) =>
      !/\.(test|fixture|fixture-data)\.tsx?$/.test(file) &&
      // Only these two hold values; another file with a like name is one more to check.
      !['styles/poe2-theme.css', 'styles/poe2-theme-today.css'].includes(file) &&
      !/^system\/(keeps-to-the-system|allowed-values)\.ts$/.test(file)
  )
  .sort()
const names = namesOf(theme, read('styles/poe2-theme-today.css'), files.map(read))

/** What each class writes, asked of the Tailwind of the app: a class it does not know is ours. */
const tailwind = await compile(
  `@import 'theme'; ${readFileSync(path.join(ROOT, '../assets/main.css'), 'utf8')
    .match(/^@theme[^{]*\{[^}]*\}/gm)
    ?.join('\n')} @tailwind utilities;`,
  {
    loadStylesheet: async () => ({
      path: 'theme',
      base: ROOT,
      content: readFileSync(createRequire(import.meta.url).resolve('tailwindcss/theme.css'), 'utf8')
    })
  }
)
const written = new Map<string, string | undefined>()
function utility(word: string): string | undefined {
  if (!written.has(word)) {
    const css = tailwind.build([word]).replaceAll('\\', '')
    const lines = css.split('\n').map((line) => line.trim())
    const from = lines.findIndex(
      (line) => line.startsWith(`.${word}`) && /^[\s:{>]/.test(line.slice(word.length + 1))
    )
    const rule = lines.slice(from, lines.indexOf('}', from) + 1)
    written.set(word, from === -1 ? undefined : rule.join('\n'))
  }
  return written.get(word)
}

describe('everything written in the look of the app', () => {
  it('comes from the system, and the debt of the old files only goes down', () => {
    const others = localsOf(files.filter((file) => file.endsWith('.css')).map(read))
    const debt = JSON.parse(readFileSync(DEBT, 'utf8')) as Debt
    const wrong: string[] = []
    const paid: Debt = {}
    for (const file of files) {
      const loose = looseEnds(file, read(file), names, utility, others)
      const found = count(loose)
      for (const kind of Object.keys(KINDS) as Kind[]) {
        const [now, before] = [found[kind] ?? 0, debt[file]?.[kind] ?? 0]
        if (Math.min(now, before) > 0) {
          paid[file] = { ...paid[file], [kind]: Math.min(now, before) }
        }
        if (now > before) {
          wrong.push(
            `${file}: ${KINDS[kind]} fora do sistema, ${now} (a dívida dele é ${before})`,
            ...loose
              .filter((one) => one.kind === kind)
              .map(({ line, found: words, instead }) => `  linha ${line}: ${words} → ${instead}`)
          )
        }
      }
    }
    expect(wrong.join('\n'), 'Use as medidas do sistema: docs/path-of-newbie/VISUAL.md').toBe('')

    if (process.env.POE2_DIVIDA_BAIXAR) {
      writeFileSync(DEBT, `${JSON.stringify(paid, null, 2)}\n`)
      return
    }
    expect(paid, 'A dívida baixou: rode este teste com POE2_DIVIDA_BAIXAR=1 e envie').toEqual(debt)
  })

  const kinds = (file: string, text: string): Kind[] =>
    looseEnds(file, text, names, utility).map(({ kind }) => kind)

  it.each<[Kind, string]>([
    ['colour', 'color: #123456'],
    ['colour', 'background: rgb(1 2 3 / 50%)'],
    ['colour', 'color: tomato'],
    ['colour', 'border-top: 1px solid indigo'],
    ['colour', 'background: color(display-p3 1 0 0)'],
    ['colour', '--mine: red; color: var(--mine)'],
    ['colour', 'color: var(--of-nobody)'],
    ['letter', 'font-size: 14px'],
    ['letter', 'font: 600 1rem/1.2 Inter'],
    ['letter', 'font-family: Georgia'],
    ['letter', 'line-height: 1.3'],
    ['letter', 'letter-spacing: 0.1em'],
    ['space', 'padding: 0 10px'],
    ['space', 'margin-left: -1em'],
    ['space', 'gap: 10pt'],
    ['space', 'grid-gap: 5px'],
    ['space', 'padding-inline: var(--poe2-space-9, 13px)'],
    ['space', '--wide: 13px; padding: var(--wide)'],
    ['corner', 'border-radius: 4px'],
    ['shadow', 'box-shadow: 0 0 9px var(--poe2-text)'],
    ['shadow', 'filter: drop-shadow(0 0 2px var(--poe2-text))'],
    ['letter', 'text-transform: uppercase'],
    ['letter', 'font-weight: 900'],
    ['colour', 'color: var(--poe2-textt)'],
    ['space', 'padding: var(--poe2-space-9)'],
    ['letter', 'font: var(--poe2-letter-9)'],
    ['oldName', 'width: var(--poe2-of-nobody)'],
    ['oldName', '--poe2-text: var(--poe2-muted)']
  ])('sees a %s by hand in a style file: %s', (kind, css) => {
    expect(kinds('a.css', `.a { ${css} }`)).toEqual([kind])
  })

  it.each<[Kind, string]>([
    ['colour', "color: 'red'"],
    ['colour', "background: isOn ? 'tomato' : 'var(--poe2-text)'"],
    ['colour', 'color: someColour'],
    ['letter', "font: '700 23px Georgia'"],
    ['letter', 'fontSize: "17px"'],
    ['letter', 'lineHeight: 1.7'],
    ['space', 'padding: 6'],
    ['space', "paddingInline: '13px'"],
    ['space', 'rowGap: 9'],
    ['space', 'marginLeft: -6'],
    ['corner', 'borderRadius: 4'],
    ['shadow', "boxShadow: '0 0 4px var(--poe2-text)'"]
  ])('sees a %s by hand in a style of a piece: %s', (kind, style) => {
    expect(kinds('a.tsx', `<i style={{ ${style} }} />`)).toEqual([kind])
  })

  it('sees what is given by its name, and what an attribute of a drawing says', () => {
    expect(kinds('a.tsx', "const s = { color: 'tomato' }\nconst a = <i style={s} />")).toEqual([
      'colour'
    ])
    expect(
      kinds('a.tsx', 'const s = { padding: 7 }\nconst a = <i style={{ width: 3, ...s }} />')
    ).toEqual(['space'])
    expect(kinds('a.tsx', '<path fill="tomato" />')).toEqual(['colour'])
    expect(kinds('a.tsx', '<path fill="none" stroke="currentColor" />')).toEqual([])
  })

  it('sees the classes of Tailwind that bring a look of their own, in any file', () => {
    expect(
      kinds('a.tsx', '<i className="slot p-[13px] text-[17px] bg-red-500 rounded-xl shadow-lg" />')
    ).toEqual(['space', 'letter', 'colour', 'corner', 'shadow'])
    expect(kinds('a.tsx', "const LOOK = 'flex hover:bg-red-500'")).toEqual(['colour'])
    expect(kinds('a.css', '.a { @apply p-4; }')).toEqual(['space'])
    expect(files.filter((file) => file.startsWith('styles/poe2-theme'))).toEqual([])
  })

  it('lets the names of the system pass', () => {
    expect(
      kinds(
        'a.css',
        `.a { /* #123456 */ font: var(--poe2-letter-2); padding: var(--poe2-space-1) 0;
          margin: 0 calc(-1 * var(--poe2-space-1) - 1px) auto; border-radius: 50%; line-height: 1;
          --wide: var(--poe2-space-4); gap: var(--wide) 10%; border: 1.5px dashed var(--poe2-line);
          color: currentcolor; mask: linear-gradient(#000, transparent); width: 72px;
          background: radial-gradient(ellipse at 50% 40%, var(--poe2-leather), transparent 80%);
          box-shadow: none; filter: var(--poe2-shadow-piece) }`
      )
    ).toEqual([])
    expect(
      kinds(
        'a.tsx',
        `<i className="po-row flex" style={{ width: 6, font: \`var(--poe2-\${name})\`, margin: 0 }}>
          red, 13px
        </i>`
      )
    ).toEqual([])
  })
})

describe('the words of the app', () => {
  const colour = (name: string): [number, number, number, number] => {
    const [, hex = ''] = new RegExp(`--poe2-${name}: #([\\da-f]+);`).exec(theme) ?? []
    const at = (from: number): number => Number.parseInt(hex.slice(from, from + 2) || 'ff', 16)
    return [at(0), at(2), at(4), at(6) / 255]
  }
  const over = (ground: string, top: string): [number, number, number] => {
    const [below, above] = [colour(ground), colour(top)]
    return [0, 1, 2].map((at) => above[at]! * above[3] + below[at]! * (1 - above[3])) as [
      number,
      number,
      number
    ]
  }
  // The lightest that words stand on: a button of a block, under the mouse.
  it.each(['text', 'muted', 'quiet', 'gain', 'loss', 'goal', 'warning', 'accent'])(
    '%s has a contrast of 4.5 on every ground',
    (name) => {
      const [red, green, blue] = colour(name)
      expect(contrast([red, green, blue], over('surface', 'raised-hover'))).toBeGreaterThan(4.5)
    }
  )
  it.each([
    ['ink', 'accent'],
    ['ink', 'accent-press'],
    ['ink', 'chosen'],
    ['set-ink', 'set-1'],
    ['set-ink', 'set-2']
  ])('%s has a contrast of 4.5 on %s', (ink, ground) => {
    expect(contrast(over(ground, ink), over(ground, ground))).toBeGreaterThan(4.5)
  })
})
