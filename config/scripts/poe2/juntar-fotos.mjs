// Puts the pictures found by hand in the index, and writes what stays without one. It may run again with each
// part of the file that comes. No picture is opened: only addresses.
// Usage: node config/scripts/poe2/juntar-fotos.mjs [found.json]
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { basesOfUniques, pictureReport, withAlike, withFound } from './game-text/found-pictures.mjs'

const inRepository = (file) => fileURLToPath(new URL(`../../../${file}`, import.meta.url))
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'))
const ofBuild = (name) => readJson(inRepository(`src/shared/poe2/build/${name}.json`))

export function joinPictures(
  found = readJson(inRepository('docs/path-of-newbie/dados/fotos-achadas.json'))
) {
  const file = inRepository('src/main/poe2/game-pictures/data/pictures.json')
  const names = ofBuild('game-names')
  const types = ofBuild('item-types')
  const bases = Object.values(types).flat()
  const uniques = inRepository('resources/pob-engine/pob/src/Data/Uniques')
  const texts = readdirSync(uniques, { recursive: true, encoding: 'utf8' })
    .filter((name) => name.endsWith('.lua'))
    .toSorted()
    .map((name) => readFileSync(path.join(uniques, name), 'utf8'))
  const { index, added, refused } = withFound(readJson(file), found)
  const { stack, ...whole } = withAlike(index, {
    bases,
    gems: names.gems,
    levels: ofBuild('gem-levels')
  })
  const next = { ...whole, uniqueBase: basesOfUniques(texts, bases), stack }
  const stacks = readJson(
    inRepository('config/scripts/poe2/game-text/site-static-list.json')
  ).length
  const { text, parts } = pictureReport(next, { names, types, stacks })
  writeFileSync(file, `${JSON.stringify(next, null, 2)}\n`)
  writeFileSync(inRepository('docs/path-of-newbie/IMAGENS-DO-JOGO.md'), text)
  return { added, refused, parts }
}

if (process.argv[1] === import.meta.filename) {
  const { added, refused, parts } = joinPictures(process.argv[2] && readJson(process.argv[2]))
  console.log(`${added} new; ${refused.length} refused`, refused)
  for (const { title, total, without, later } of parts) {
    console.log(`${title}: ${total - without.length} of ${total}; later: ${later.length}`)
  }
}
