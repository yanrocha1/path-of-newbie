// Writes where the game's own site has the picture of each gem, base and unique: addresses only, no
// picture. Also writes docs/path-of-newbie/IMAGENS-DO-JOGO.md with what stayed without one.
// Usage: node config/scripts/poe2/generate-game-pictures.mjs <commit of Exiled Exchange 2> [items.ndjson]
// Without the file, it is downloaded from that commit.
// With `--stacks-only` in place of both, it only writes again where the picture of what comes in piles is,
// from the list kept in game-text/site-static-list.json, and opens nothing.
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import {
  packAddress,
  PICTURE_ORIGIN
} from '../../../src/main/poe2/game-pictures/picture-address.ts'
import { stackPictures } from './game-text/stack-pictures.mjs'
import { joinPictures } from './juntar-fotos.mjs'

const inRepository = (path) => fileURLToPath(new URL(`../../../${path}`, import.meta.url))
const INDEX = inRepository('src/main/poe2/game-pictures/data/pictures.json')
const staticList = JSON.parse(
  readFileSync(inRepository('config/scripts/poe2/game-text/site-static-list.json'), 'utf8')
)
const stack = stackPictures(staticList, (image) => packAddress(`${PICTURE_ORIGIN}${image}`))

const [commit, file] = process.argv.slice(2)
if (commit === '--stacks-only') {
  const index = JSON.parse(readFileSync(INDEX, 'utf8'))
  writeFileSync(INDEX, `${JSON.stringify({ ...index, stack }, null, 1)}\n`)
  joinPictures()
  console.log(`stack: ${Object.keys(stack).length}`)
  process.exit(0)
}
if (!/^[0-9a-f]{40}$/.test(commit ?? '')) {
  throw new Error('Give the whole commit of github.com/Kvan7/Exiled-Exchange-2.')
}
const readJson = (name) =>
  JSON.parse(readFileSync(inRepository(`src/shared/poe2/build/${name}.json`), 'utf8'))

async function download() {
  const address = `https://raw.githubusercontent.com/Kvan7/Exiled-Exchange-2/${commit}/renderer/public/data/en/items.ndjson`
  const answer = await fetch(address)
  if (!answer.ok) {
    throw new Error(`${address}: ${answer.status}`)
  }
  return answer.text()
}
const listed = (file ? readFileSync(file, 'utf8') : await download())
  .split('\n')
  .filter(Boolean)
  .map((line) => JSON.parse(line))

/** "Oisín's Oath" and "Oisin's Oath" are the same name. */
const plain = (name) =>
  name.normalize('NFD').replace(/\p{M}/gu, '').replaceAll('’', "'").toLowerCase()
const found = { GEM: new Map(), ITEM: new Map(), UNIQUE: new Map() }
const byDrawing = new Map()
const idKey = (id) =>
  id
    .slice(id.lastIndexOf('/') + 1)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .replace(/supportgem|skillgem|support|gem/g, '')
for (const { namespace, refName, icon } of listed) {
  const packed = refName && found[namespace] ? packAddress(icon) : null
  if (packed && !found[namespace].has(plain(refName))) {
    found[namespace].set(plain(refName), packed)
    if (namespace === 'GEM') {
      byDrawing.set(idKey(packed), packed)
    }
  }
}

const names = readJson('game-names')
const levels = new Map(readJson('gem-levels').flatMap((same) => same.map((name) => [name, same])))
const ids = new Map()
const lua = readFileSync(inRepository('resources/pob-engine/pob/src/Data/Gems.lua'), 'utf8')
for (const block of lua
  .replaceAll('\r\n', '\n')
  .split(/\n\t\["Metadata\//)
  .slice(1)) {
  const field = (key) => new RegExp(`^\\t\\t${key} = "([^"]+)",$`, 'm').exec(block)?.[1]
  const name = field('name')
  ids.set(name, [...(ids.get(name) ?? []), field('gameId') ?? '', field('variantId') ?? ''])
}

const NUMERAL = / (I|II|III|IV|V)$/
const bare = (name) => plain(name.replace(NUMERAL, ''))
const byBareName = new Map()
for (const name of names.gems) {
  byBareName.set(bare(name), [...(byBareName.get(bare(name)) ?? []), name])
}
/** Its own name, then the game's id, then the same support at another level. */
function gemPicture(name) {
  const own = found.GEM.get(plain(name))
  if (own) {
    return [own, 'name']
  }
  const byId = (ids.get(name) ?? [])
    .map((id) => idKey(id))
    .filter(Boolean)
    .map((id) => byDrawing.get(id))
    .find(Boolean)
  if (byId) {
    return [byId, 'id']
  }
  const near = [bare(name), ...(byBareName.get(bare(name)) ?? []), ...(levels.get(name) ?? [])]
    .map((other) => found.GEM.get(plain(other)))
    .find(Boolean)
  return near ? [near, 'level'] : null
}
/** What a rune does to a base does not change its drawing. */
const RUNES = /^(?:Runeforged|Runemastered) /
function basePicture(name) {
  const own = found.ITEM.get(plain(name))
  const below = found.ITEM.get(plain(name.replace(RUNES, '')))
  return own ? [own, 'name'] : below ? [below, 'rune'] : null
}
const uniquePicture = (name) => {
  const own = found.UNIQUE.get(plain(name))
  return own ? [own, 'name'] : null
}

const bases = [...new Set(Object.values(readJson('item-types')).flat())].sort()
const index = { source: `Exiled Exchange 2 ${commit}` }
for (const [kind, all, pictureOf, least] of [
  ['gem', names.gems, gemPicture, 700],
  ['base', bases, basePicture, 1000],
  ['unique', names.uniques, uniquePicture, 350]
]) {
  const pictures = {}
  const how = {}
  for (const name of all) {
    const [packed, by] = pictureOf(name) ?? []
    if (packed) {
      pictures[name] = packed
      how[by] = (how[by] ?? 0) + 1
    }
  }
  const count = Object.keys(pictures).length
  if (count < least) {
    throw new Error(`Only ${count} for ${kind}: the data's format changed.`)
  }
  index[kind] = pictures
  console.log(`${kind}: ${count} of ${all.length}`, how)
}
index.stack = stack

writeFileSync(INDEX, `${JSON.stringify(index, null, 1)}\n`)
// What was found by hand goes in again, and the lists of what is missing are written.
joinPictures()
