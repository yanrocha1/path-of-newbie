/**
 * Writes the game's Atlas trees in the app's own Atlas format, once for each language of the app.
 *
 * Source: the `data` folder of https://github.com/repoe-fork/poe2 (served at repoe-fork.github.io/poe2).
 *   git clone --depth 1 --filter=blob:none --no-checkout https://github.com/repoe-fork/poe2 <folder>
 *   git -C <folder> checkout HEAD -- data/passive_skill_trees data/Portuguese/passive_skill_trees \
 *     data/stat_translations data/Portuguese/stat_translations \
 *     data/keywords.json data/Portuguese/keywords.json version.txt
 *   node config/scripts/poe2/generate-atlas.mjs <folder>             (--masters: only the three masters)
 * What each choice point offers is not in that folder: it comes from atlas-options/options.json.
 * The names of the options of the three masters are not either: atlas-options/masters.json.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { withOptions } from './atlas-options/join-options.mjs'
import { linesOf, mark, plain, tells } from './atlas-options/game-texts.mjs'
import { writeMasters } from './atlas-options/write-masters.mjs'

const OUT = path.resolve(import.meta.dirname, '../../../resources/poe2-atlas')
const LANGUAGES = { en: 'data', 'pt-BR': 'data/Portuguese' }
/**
 * In the order of the screen, with the names the game's own texts use. Codes stay neutral.
 * The data calls the last one Incursion, and the game's screen calls it Temple: the name here is the one
 * of the screen, while `group` and `icon` stay as in the data. The names the app wrote before are in
 * FORMER_NAMES, in src/shared/poe2/atlas-tools/atlas-words.ts.
 */
const TREES = [
  { id: 'main', group: undefined, icon: 'atlas', names: { en: 'Atlas', 'pt-BR': 'Atlas' } },
  { id: 'tree-2', group: 'Breach', icon: 'breach', names: { en: 'Breach', 'pt-BR': 'Fenda' } },
  {
    id: 'tree-3',
    group: 'Delirium',
    icon: 'delirium',
    names: { en: 'Delirium', 'pt-BR': 'Delírio' }
  },
  { id: 'tree-4', group: 'Ritual', icon: 'ritual', names: { en: 'Ritual', 'pt-BR': 'Ritual' } },
  {
    id: 'tree-5',
    group: 'Expedition',
    icon: 'expedition',
    names: { en: 'Expedition', 'pt-BR': 'Expedição' }
  },
  { id: 'tree-6', group: 'Abyss', icon: 'abyss', names: { en: 'Abyss', 'pt-BR': 'Abismo' } },
  {
    id: 'tree-7',
    group: 'Incursion',
    icon: 'incursion',
    names: { en: 'Temple', 'pt-BR': 'Templo' }
  }
]
const START = { en: 'Start', 'pt-BR': 'Início' }

/** The drawings that are the portrait of someone the hidden names tell of. */
const PORTRAITS = new Set(['disablingmasteralva', 'expeditiondannig'])

const source = process.argv[2]
if (!source) {
  console.error('Say which folder has the clone of repoe-fork/poe2.')
  process.exit(1)
}

const read = (folder, file) => JSON.parse(readFileSync(path.join(source, folder, file), 'utf8'))
/** The drawing's own file name: the 88 of them are all different. */
const iconSlug = (icon) => path.posix.basename(icon.toLowerCase(), '.dds')

function placesOf({ groups, orbit_radii: radii, skills_per_orbit: perOrbit }) {
  const places = new Map()
  for (const [index, group] of groups.entries()) {
    for (const { hash, radius, position_clockwise: at, connections, splines } of group.passives) {
      const angle = (2 * Math.PI * at) / perOrbit[radius]
      places.set(hash, {
        x: group.x + Math.sin(angle) * radii[radius],
        y: group.y - Math.cos(angle) * radii[radius],
        group: index,
        middle: group,
        orbit: radius,
        links: connections.map((to, link) => ({ to, spline: splines[link] ?? 0 }))
      })
    }
  }
  return places
}

/** The signed radius of a curved line, seen from its first point; null when it is straight. */
function bendOf(from, to, spline, radii) {
  const length = Math.hypot(to.x - from.x, to.y - from.y)
  const radius = radii[Math.abs(spline)]
  if (spline !== 0 && radius && length < radius * 2) {
    return Math.sign(spline) * radius
  }
  if (spline === 0 && from.group === to.group && from.orbit === to.orbit && from.orbit !== 0) {
    const { x, y } = from.middle
    const side = (to.x - from.x) * (y - from.y) - (to.y - from.y) * (x - from.x)
    return (side < 0 ? 1 : -1) * radii[from.orbit]
  }
  return null
}

const round = (value) => Math.round(value * 10) / 10

function kindOf(node, isRoot) {
  if (isRoot) {
    return 'start'
  }
  if (node.is_free) {
    return 'free'
  }
  return node.is_keystone ? 'choice' : node.is_notable ? 'notable' : 'small'
}

function write(language) {
  const english = read(LANGUAGES.en, 'passive_skill_trees/Atlas.json')
  const own = read(LANGUAGES[language], 'passive_skill_trees/Atlas.json')
  const places = placesOf(english)
  const roots = new Set(english.roots)
  const trees = TREES.map(({ id, group, icon, names }) => {
    const members = Object.values(english.passives).filter(
      (node) => node.atlas_subtree?.id === group
    )
    const inTree = new Set(members.map(({ hash }) => hash))
    const bends = []
    const nodes = members.map((node) => {
      const place = places.get(node.hash)
      const said = own.passives[node.hash]
      const lines = linesOf(node.stat_text)
      const saidLines = linesOf(said.stat_text)
      // Line by line only when both languages have the same lines; else one secret hides them all.
      const matched = lines.length === saidLines.length
      const isSafe = (index) => !tells(matched ? lines[index] : lines.join(' '))
      const isRoot = roots.has(node.hash)
      const drawn = iconSlug(node.icon)
      const links = place.links.filter(({ to }) => inTree.has(to))
      for (const { to, spline } of links) {
        const bend = bendOf(place, places.get(to), spline, english.orbit_radii)
        if (bend !== null) {
          bends.push([node.hash, to, bend])
        }
      }
      const point = {
        id: node.hash,
        x: round(place.x),
        y: round(place.y),
        kind: kindOf(node, isRoot),
        name: isRoot ? mark(START[language], true) : mark(plain(said.name), !tells(node.name)),
        effects: saidLines.map((line, index) => mark(line, isSafe(index))),
        edges: links.map(({ to }) => to),
        ...(isRoot || drawn === 'masteryblank' ? {} : { icon: drawn }),
        ...(PORTRAITS.has(drawn) ? { iconTells: true } : {})
      }
      return withOptions(point, language, { log: node.id, name: plain(node.name) })
    })
    return {
      id,
      kind: group ? 'mechanic' : 'main',
      name: { text: names[language], safe: true },
      ...(icon ? { icon } : {}),
      nodes,
      bends
    }
  })
  const atlas = {
    format: 'path-of-newbie/atlas-package',
    schema: 1,
    version: readFileSync(path.join(source, 'version.txt'), 'utf8').trim(),
    language,
    source: 'RePoE (repoe-fork.github.io/poe2)',
    trees
  }
  writeFileSync(path.join(OUT, `${language}.json`), `${JSON.stringify(atlas)}\n`)
  const texts = trees.flatMap(({ nodes }) =>
    nodes.flatMap(({ name, effects }) => [name, ...effects])
  )
  const hidden = texts.filter(({ safe }) => !safe).length
  console.log(
    `${language}: ${trees.length} trees, ${texts.length} texts, ${hidden} hidden without spoilers`
  )
}

if (!process.argv.includes('--masters')) {
  mkdirSync(OUT, { recursive: true })
  Object.keys(LANGUAGES).forEach(write)
}
writeMasters(read, LANGUAGES)
