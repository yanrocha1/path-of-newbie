// Two rules of the same weight are settled by which file comes last. A file brought by a component
// lands wherever the packer puts it, so the installed app and the proof pages looked different.
import { globSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { expect, it } from 'vitest'

const ROOT = path.resolve(import.meta.dirname, '..')
const read = (file: string): string => readFileSync(path.join(ROOT, file), 'utf8')
const listed = (sheet: string): string[] =>
  [...read(`styles/${sheet}`).matchAll(/^@import '([^']+)';$/gm)].map(([, file]) =>
    path.posix.normalize(`styles/${file}`)
  )

const all = listed('every-look.css')
const glance = listed('every-look-glance.css')
/** Only for the windows beside the game, for a proof page or for a saved file. */
const APART = [
  'styles/poe2-glance.css',
  'styles/poe2-over.css',
  'styles/poe2-panel-over.css',
  'styles/poe2-whole-over.css'
]
const NEVER = ['styles/poe2-theme-today.css', 'system/catalogue/catalogue.css']

it('no component brings a look of its own', () => {
  const ROOTS = ['shell/Poe2Shell.tsx', 'glance/main.tsx', 'system/catalogue/ProofPage.tsx']
  const own = globSync('**/*.{ts,tsx}', { cwd: ROOT })
    .map((file) => file.replaceAll('\\', '/'))
    .filter((file) => !/\.(fixture|fixture-data)\.tsx?$/.test(file) && !ROOTS.includes(file))
    .filter((file) => /^\s*import\s+(\w+\s+from\s+)?'[^']+\.css'/m.test(read(file)))
  expect(own, 'Ponha a folha em styles/every-look.css').toEqual([])
})

it('every look is listed once, and the screens come after the system', () => {
  const files = globSync('**/*.css', { cwd: ROOT }).map((file) => file.replaceAll('\\', '/'))
  const known = [
    ...all,
    ...APART,
    ...NEVER,
    'styles/every-look.css',
    'styles/every-look-glance.css'
  ]
  expect(known.toSorted()).toEqual(files.toSorted())
  const system = all.map((file) => file.startsWith('system/'))
  const first = system.indexOf(true)
  expect(system.slice(first, system.lastIndexOf(true) + 1)).not.toContain(false)
  for (const screen of ['atlas/', 'playing/', 'screens/', 'leveling/', 'map-room/', 'shell/']) {
    expect(all.findIndex((file) => file.startsWith(screen))).toBeGreaterThan(
      system.lastIndexOf(true)
    )
  }
})

it('the windows beside the game follow the same order', () => {
  expect(glance).toEqual([...all.filter((file) => glance.includes(file)), ...APART])
})
