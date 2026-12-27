/**
 * Writes the game's Atlas trees in the app's own Atlas format, once for each language of the app.
 *
 * Source: the `data` folder of https://github.com/repoe-fork/poe2 (served at repoe-fork.github.io/poe2).
 *   git clone --depth 1 --filter=blob:none --no-checkout https://github.com/repoe-fork/poe2 <folder>
 *   git -C <folder> checkout HEAD -- data/passive_skill_trees data/Portuguese/passive_skill_trees version.txt
 *   node config/scripts/poe2/generate-atlas.mjs <folder>
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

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

/**
 * Someone read the 191 texts of 1.0.1: these words name a boss, a person, a faction, a place or the
 * story. A text with one of them stays hidden while spoilers are off, in every language.
 */
const TELLS = [
  'Abyssal Depths',
  'Adversary',
  'Ailith',
  'Amanamu',
  'Anomaly Map',
  'Apex Predators',
  'Architect',
  'Atziri',
  'Audience',
  'Azmeri',
  'Bardiyan',
  'Citadel',
  'Cleansed',
  'Corrupted Nexus',
  'Deadly Map Boss',
  'Delwyn',
  'Draíocht',
  'Edict',
  'Ezomyte',
  'Fallen Knight',
  'Faridun',
  'Farrow',
  'Feeling Lucky',
  'Fractured Lake',
  'Genesis Tree',
  'Grasping Orchid',
  'Head',
  'Healing the Land',
  'Hive',
  'Incubator',
  'Kalguuran',
  'King',
  'Kurgal',
  'Lichborn',
  'Matriarch',
  'Megalith',
  'Moment of Zen',
  'Nameless',
  'Overlord',
  'Patriarch',
  'Precursor',
  'Queen',
  'Royal',
  'Sacred',
  'Seer',
  'Sentr',
  'Serle',
  'Shape the Chains',
  'Silent Cave',
  'Simulacrum',
  'Study the Chains',
  'Swarm',
  'Temple',
  'The Lost',
  'Ulaman',
  'Undead',
  'Unseen',
  'Untainted Paradise',
  'Vaal',
  'Verisium',
  'Viridi',
  'Vruun',
  'Wildwood',
  'Xesht',
  'Xipocado',
  'Zantipi'
]
/** The drawings that are the portrait of someone the hidden names tell of. */
const PORTRAITS = new Set(['disablingmasteralva', 'expeditiondannig'])
const tells = new RegExp(`\\b(${TELLS.join('|')})`, 'i')

const source = process.argv[2]
if (!source) {
  console.error('Say which folder has the clone of repoe-fork/poe2.')
  process.exit(1)
}

const read = (folder, file) => JSON.parse(readFileSync(path.join(source, folder, file), 'utf8'))
const plain = (text) =>
  text
    .replace(/\[([^|\]]+)\|([^\]]+)\]/g, '$2')
    .replace(/\[([^\]]+)\]/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
const UNFINISHED = /\b(a|by|for|in|nearby|of|the|to|da|de|do|em|na|no|o|por|um|uma)$/
/** One line of the game is one effect; a line cut only to fit the game's box is put together. */
function linesOf(texts) {
  const lines = []
  for (const line of texts
    .flatMap((text) => text.split(/\r?\n/))
    .map(plain)
    .filter(Boolean)) {
    if (lines.length > 0 && (/^\p{Ll}/u.test(line) || UNFINISHED.test(lines.at(-1)))) {
      lines.push(`${lines.pop()} ${line}`)
    } else {
      lines.push(line)
    }
  }
  return lines
}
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
      const isSafe = (index) => !tells.test(matched ? lines[index] : lines.join(' '))
      const mark = (text, safe) => (safe ? { text, safe } : { text })
      const isRoot = roots.has(node.hash)
      const drawn = iconSlug(node.icon)
      const links = place.links.filter(({ to }) => inTree.has(to))
      for (const { to, spline } of links) {
        const bend = bendOf(place, places.get(to), spline, english.orbit_radii)
        if (bend !== null) {
          bends.push([node.hash, to, bend])
        }
      }
      return {
        id: node.hash,
        x: round(place.x),
        y: round(place.y),
        kind: kindOf(node, isRoot),
        name: isRoot ? mark(START[language], true) : mark(plain(said.name), !tells.test(node.name)),
        effects: saidLines.map((line, index) => mark(line, isSafe(index))),
        edges: links.map(({ to }) => to),
        ...(isRoot || drawn === 'masteryblank' ? {} : { icon: drawn }),
        ...(PORTRAITS.has(drawn) ? { iconTells: true } : {})
      }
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

mkdirSync(OUT, { recursive: true })
Object.keys(LANGUAGES).forEach(write)
