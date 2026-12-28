import { globSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { contrast } from './catalogue/measure'
import { count, looseEnds, namesOf, type Kind } from './keeps-to-the-system'

const ROOT = path.resolve(import.meta.dirname, '..')
const DEBT = path.join(import.meta.dirname, 'debt.json')
const read = (file: string): string =>
  readFileSync(path.join(ROOT, file), 'utf8').replaceAll('\r\n', '\n')

const theme = read('styles/poe2-theme.css')
const names = namesOf(theme, read('styles/poe2-theme-today.css'))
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
      !/\.(test|fixture|fixture-data)\.tsx?$|^styles\/poe2-theme|keeps-to-the-system/.test(file)
  )
  .sort()

describe('everything written in the look of the app', () => {
  it('comes from the system, and the debt of the old files only goes down', () => {
    const debt = JSON.parse(readFileSync(DEBT, 'utf8')) as Debt
    const wrong: string[] = []
    const paid: Debt = {}
    for (const file of files) {
      const loose = looseEnds(file, read(file), names)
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

  it('sees each kind of value written by hand, and lets the names of the system pass', () => {
    const kinds = (file: string, text: string): Kind[] =>
      looseEnds(file, text, names).map(({ kind }) => kind)
    expect(kinds('a.css', '.a { color: #123456; background: rgb(1 2 3 / 50%) }')).toEqual([
      'colour',
      'colour'
    ])
    expect(kinds('a.css', '.a {\n  font-size: 14px;\n  font: 600 1rem/1.2 Inter;\n}')).toEqual([
      'letter',
      'letter'
    ])
    expect(kinds('a.css', '.a { padding: 0 10px; margin-left: -1em; gap: 5px }')).toHaveLength(3)
    expect(
      kinds('a.css', '.a { border-radius: 4px; box-shadow: 0 0 9px var(--poe2-text) }')
    ).toEqual(['corner', 'shadow'])
    expect(kinds('a.css', '.a { font: var(--poe2-title-size) }')).toEqual(['letter', 'oldName'])
    expect(kinds('a.tsx', "const a = '#fff4e9'; <i style={{ padding: 6 }} />")).toEqual([
      'colour',
      'space'
    ])
    expect(
      kinds(
        'a.css',
        `.a { /* #123456 */ font: var(--poe2-letter-2); padding: var(--poe2-space-1) 0;
          margin: 0 calc(-1 * var(--poe2-space-1) - 1px); border-radius: 50%;
          color: currentcolor; mask: linear-gradient(#000, transparent); width: 72px;
          box-shadow: none; filter: var(--poe2-shadow-piece) }`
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
