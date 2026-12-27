// Writes the closed list of the game's names the AI may be told, from Path of Building's own data.
// Usage: node config/scripts/poe2/generate-game-names.mjs <folder of Path of Building for PoE 2>
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const [source] = process.argv.slice(2)
if (!source) {
  throw new Error('Give the folder of Path of Building for PoE 2, the one with manifest.xml.')
}
const data = path.join(source, 'src', 'Data')
const read = (...parts) => readFileSync(path.join(...parts), 'utf8').replaceAll('\r\n', '\n')
const readLuaIn = (folder) =>
  readdirSync(folder)
    .filter((name) => name.endsWith('.lua'))
    .map((name) => read(folder, name))
const sorted = (names) => [...new Set(names)].sort()
const firsts = (text, pattern) => [...text.matchAll(pattern)].map((match) => match[1])

const version = /<Version number="([^"]+)"/.exec(read(source, 'manifest.xml'))?.[1]
if (!version) {
  throw new Error('manifest.xml has no version.')
}

const bases = sorted([
  ...readLuaIn(path.join(data, 'Bases')).flatMap((text) => firsts(text, /^\tname = "([^"]+)",$/gm)),
  // Builds saved before 1.0 still carry the older names.
  ...firsts(read(data, 'RenamedBases_1_0.lua'), /^\t\["([^"]+)"\] = /gm),
  // Renamed in 0.28.0 and left out of that list; the engine's harness knows it too.
  'Runemastered Torment Jacket'
])
const gems = sorted(firsts(read(data, 'Gems.lua'), /^\t\tname = "([^"]+)",$/gm))
const known = new Set(bases)
const uniques = sorted([
  ...readLuaIn(path.join(data, 'Uniques')).flatMap((text) => firsts(text, /\[\[\n([^\n]+)\n/g)),
  // The ones built by code: a table that opens with a name and its base.
  ...[
    ...read(data, 'Uniques', 'Special', 'Generated.lua').matchAll(
      /= \{\n\s*"([^"\n]+)",\n\s*"([^"\n]+)",/g
    )
  ]
    .filter((match) => known.has(match[2]))
    .map((match) => match[1])
])

for (const [kind, names] of Object.entries({ bases, gems, uniques })) {
  if (names.length < 100) {
    throw new Error(`Only ${names.length} ${kind}: the data's format changed.`)
  }
}

const output = fileURLToPath(
  new URL('../../../src/shared/poe2/build/game-names.json', import.meta.url)
)
writeFileSync(
  output,
  `${JSON.stringify({ source: `Path of Building (PoE 2) ${version}`, bases, uniques, gems }, null, 2)}\n`
)
console.log(`${version}: ${bases.length} bases, ${uniques.length} uniques, ${gems.length} gems`)
