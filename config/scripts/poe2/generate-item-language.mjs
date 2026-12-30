// Writes what the app needs to read an item copied from the game in Portuguese: each official text with
// the English one of the same identifier. Give the folder of a copy of the site, or it opens the site.
// Usage: node config/scripts/poe2/generate-item-language.mjs [folder] [--site=folder]
// The second folder has the lists of the official site, as `/api/trade2/data/stats` gives them: from
// www.pathofexile.com in `www-stats.json` and from br.pathofexile.com in `br-stats.json`. Only they say
// the names of what some items bring, such as "Legacy of Ruby". The app itself never opens that site.
// With `--lists-only`, it opens nothing: it writes again the names of what comes in piles, from
// game-text/site-static-list.json, and adds the sentences still missing, from game-text/site-stats-pt.json.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { shapeOf, shapeOfRule } from '../../../src/shared/poe2/game-language/index.ts'
import {
  affixesBack,
  affixModsBack,
  basesBack,
  halvesBack,
  linesBack,
  namedLines,
  namesBack,
  phrasesBack,
  rulesBack,
  siteLines,
  stacksBack,
  uniquesOf
} from './game-text/item-translation.mjs'
import { filesIn } from './game-text/site-files.mjs'
import { usedTexts } from './game-text/used-texts.mjs'

/** The sentences of items are in these. */
const FILES = [
  'stat_descriptions',
  'advanced_mod_stat_descriptions',
  'utility_flask_buff_stat_descriptions'
]
const WORN = new Set(
  'Life Flask,Mana Flask,Charm,Amulet,Ring,Belt,Glove,Boot,Body Armour,Helmet,Shield,Tower Shield,Targe,Crest Shield,Buckler,Quiver,Claw,Dagger,Wand,Bow,Sceptre,Spear,Crossbow,Flail,Talisman,Trap,Fishing Rod,Jewel,One Hand Sword,One Hand Axe,One Hand Mace,Two Hand Sword,Two Hand Axe,Two Hand Mace'
    .split(',')
    .map((name) => `${name}s`)
    .concat(['Staves', 'Quarterstaves', 'Foci', 'Coin'])
)

const root = fileURLToPath(new URL('../../../', import.meta.url))
const engine = path.join(root, 'resources/pob-engine/pob/src/Data')
const output = path.join(root, 'src/main/poe2/item-language/data/portuguese.json')
const args = process.argv.slice(2)
const stacks = stacksBack(
  JSON.parse(readFileSync(new URL('./game-text/site-static-list.json', import.meta.url), 'utf8'))
)
const listed = JSON.parse(
  readFileSync(new URL('./game-text/site-stats-pt.json', import.meta.url), 'utf8')
)
const pseudo = new Set(
  [
    ...readFileSync(path.join(engine, 'TradeSiteStats.lua'), 'utf8').matchAll(
      /"pseudo\.[^"]+",\s*\["text"\] = "([^"]+)"/g
    )
  ].map(([, text]) => text)
)
if (args.includes('--lists-only')) {
  const { lines: last, ...before } = JSON.parse(readFileSync(output, 'utf8'))
  const more = siteLines(listed, { ...before, lines: last }, pseudo)
  writeFileSync(output, `${JSON.stringify({ ...before, stacks, lines: [...last, ...more] })}\n`)
  console.log('stacks', Object.keys(stacks).length, 'new lines', more.length)
  process.exit(0)
}
const { readText, needed, pairsOf } = filesIn(args.find((arg) => !arg.startsWith('--')))
const site = args.find((arg) => arg.startsWith('--site='))?.slice('--site='.length)
const lists = site
  ? ['www', 'br'].map((name) =>
      JSON.parse(readFileSync(path.join(site, `${name}-stats.json`), 'utf8'))
    )
  : null

const version = (await readText('version.txt'))?.trim()
const mods = await needed('mods.json')
const bases = await needed('base_items.json')
const uniques = await needed('uniques.json')
const [classes, classesSaid] = await needed('item_classes.json')
const gems = await needed('skill_gems.json')
const skills = await needed('skills.json')
const trees = await needed('passive_skill_trees/Default.json')
const files = await pairsOf(FILES.map((file) => `stat_translations/${file}.json`))
if (files.length !== FILES.length) {
  throw new Error('A file of sentences is not there in both languages.')
}

const used = new Set(
  [...usedTexts(root).lines]
    .map((line) => line.replace(/^Bonded: /, ''))
    .flatMap((line) => [line, ...line.split('\n')])
    .map((line) => shapeOf(line).shape)
)
const isUsed = (text) =>
  [text, ...text.split('\n')].some((line) => used.has(shapeOfRule(line).shape))
const folder = path.join(engine, 'Uniques')
const written = readdirSync(folder).flatMap((name) =>
  name.endsWith('.lua') ? [...uniquesOf(readFileSync(path.join(folder, name), 'utf8'))] : []
)
const runes = [
  ...readFileSync(path.join(engine, 'ModRunes.lua'), 'utf8').matchAll(/^\t+"(.+)",$/gm)
]
const classNames = Object.fromEntries(
  Object.entries(classes).flatMap(([id, { name }]) => (WORN.has(name) ? [[id, name]] : []))
)

const lines = linesBack(files, { mods: mods[0], bases: bases[0], isUsed })
const phrases = phrasesBack(files)
const affixes = affixesBack(mods)
const gemsOf = (type) =>
  namesBack([
    {
      pair: gems,
      name: ({ base_item: item }) => item?.display_name,
      wanted: ({ gem_type: own }) => own === type
    }
  ])
const isPoint = ({ is_notable: notable, is_keystone: keystone }) => notable || keystone
const rules = rulesBack([...lines, ...(lists ? namedLines(lists, { lines, phrases }) : [])], {
  uniques: written,
  runes: runes.map(([, line]) => line.replaceAll('\\n', '\n')),
  classNames
})
const known = {
  version,
  classes: namesBack([{ pair: [classes, classesSaid] }]),
  bases: basesBack(bases, classNames),
  uniques: namesBack([{ pair: uniques }]),
  // An effect inside a skill may have the translated name of a gem: an item gives the gem.
  skills: {
    ...namesBack([{ pair: skills, name: ({ active_skill: skill }) => skill?.display_name }]),
    ...gemsOf('active')
  },
  supports: gemsOf('support'),
  points: namesBack([{ pair: trees.map(({ passives }) => passives), wanted: isPoint }]),
  affixes,
  affixMods: affixModsBack(mods[0], affixes),
  halves: halvesBack(mods, written),
  phrases,
  stacks,
  lines: rules
}
const translation = {
  ...known,
  lines: [...rules, ...siteLines(listed, known, pseudo)]
}

const many = (names) => Object.values(names).filter(Array.isArray).length
for (const [kind, names] of Object.entries(translation)) {
  if (typeof names === 'object') {
    console.log(
      kind,
      Object.keys(names).length,
      Array.isArray(names) ? '' : `of two: ${many(names)}`
    )
  }
}
if (translation.lines.length < 3000 || Object.keys(translation.bases).length < 500) {
  throw new Error('Too little was found: the files changed. Nothing was written.')
}
const everything = JSON.stringify(translation)
writeFileSync(output, `${everything}\n`)
console.log(`${Math.round(everything.length / 1024)} KB in ${path.relative(root, output)}`)
