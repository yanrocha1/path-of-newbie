// Writes the game's official Portuguese texts for what the app shows, joined to the English ones by
// identifier. Run it on a PC that opens the site, or give the folder of a copy of it.
// Usage: node config/scripts/poe2/generate-game-language.mjs [folder] [--game-version=1.0.0]
import { readdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { gameWords, shapeOf } from '../../../src/shared/poe2/game-language/index.ts'
import { filesIn } from './game-text/site-files.mjs'
import {
  aboutsOf,
  costRulesOf,
  gemTextsOf,
  namesOf,
  pointNamesOf,
  rulesOf
} from './game-text/translation.mjs'
import { skillTextFiles, usedTexts } from './game-text/used-texts.mjs'

const root = fileURLToPath(new URL('../../../', import.meta.url))
const args = process.argv.slice(2)
const { readText, needed, pairsOf } = filesIn(args.find((arg) => !arg.startsWith('--')))
const saidVersion = args.find((arg) => arg.startsWith('--game-version='))?.split('=')[1]
const output = path.join(root, 'src/renderer/src/poe2/game-tip/data/pt.json')
const engine = path.join(root, 'resources/pob-engine/pob/src/Data')

const general = readdirSync(path.join(engine, 'StatDescriptions'))
  .filter((file) => file.endsWith('.lua'))
  .map((file) => file.replace(/\.lua$/, '.json'))
  // The first file to say a sentence decides it, and items use this one.
  .sort((a, b) => (b === 'stat_descriptions.json') - (a === 'stat_descriptions.json'))

const version = saidVersion ?? (await readText('version.txt'))?.trim()
if (!version || !/^[\d.]+$/.test(version)) {
  throw new Error('The files do not say their game version: give it with --game-version=...')
}
const used = usedTexts(root)
const [bases, gems, skills, uniques] = [
  await needed('base_items.json'),
  await needed('skill_gems.json'),
  await needed('skills.json'),
  await needed('uniques.json')
]
const [tags, classes, ascendancies, costs, keywords] = [
  await needed('gem_tags.json'),
  await needed('item_classes.json'),
  await needed('ascendancies.json'),
  await needed('cost_types.json'),
  await needed('keywords.json')
]
await needed('stat_translations/stat_descriptions.json')
const tree = (await needed('passive_skill_trees/Default.json')).map(({ passives }) => passives)
const stats = await pairsOf(
  [...general, ...skillTextFiles(engine)].map((file) => `stat_translations/${file}`)
)
const tagRecords = tags.map((file) =>
  Object.fromEntries(Object.entries(file).map(([id, text]) => [id, { text }]))
)

const said = rulesOf(stats, used.lines)
const ofGems = gemTextsOf({ gems, skills }, used.gemRecords)
const gemNames = { pair: gems, fields: ['display_name'] }
const skillNames = { pair: skills, fields: ['display_name'] }
const points = namesOf([{ pair: tree, fields: ['name'] }], used.points)
const translation = {
  version,
  names: {
    bases: namesOf([{ pair: bases, fields: ['name'] }], used.bases),
    uniques: namesOf([{ pair: uniques, fields: ['name'] }], used.uniques),
    gems: { ...namesOf([gemNames, skillNames], used.gems), ...ofGems.names },
    points: { ...points, ...pointNamesOf(tree, points, used.points) },
    words: namesOf(
      [
        { pair: tagRecords, fields: ['text'] },
        { pair: classes, fields: ['category'] },
        { pair: classes, fields: ['name'] },
        { pair: ascendancies, fields: ['name'] },
        { pair: gems, fields: ['crafting_types'] },
        gemNames,
        skillNames,
        { pair: skills, fields: ['label'] },
        { pair: keywords, fields: ['term'] }
      ],
      used.words
    )
  },
  abouts: {
    ...aboutsOf({ pair: skills, fields: ['description'] }, used.effectAbouts),
    ...ofGems.abouts
  },
  lines: [...costRulesOf(costs), ...said.lines],
  phrases: said.phrases
}

// Checked with the very code the app reads it with.
const words = gameWords(translation)
const share = (done, all) => Math.round((100 * done) / Math.max(1, all))
// What the game itself shows in English is not missing.
const usedLines = [...used.lines].filter((line) => !said.untranslated.has(shapeOf(line).shape))
const covered = {
  ...Object.fromEntries(
    Object.entries(translation.names).map(([kind, names]) => [
      kind,
      share(Object.keys(names).length, used[kind].size)
    ])
  ),
  abouts: share(Object.keys(translation.abouts).length, Object.keys(used.gemRecords).length),
  lines: share(usedLines.filter((line) => words.line(line) !== line).length, usedLines.length)
}
console.log(`Game ${version}. Translated, in %:`, covered)
console.log('Lines the game itself has in English:', used.lines.size - usedLines.length)

const everything = JSON.stringify(translation)
const counted = (pattern) => (everything.match(pattern) ?? []).length
console.log('Words of Brazil:', counted(/\b(?:você|vocês|seu|sua)\b/gi), {
  'words of Portugal': counted(/\b(?:teu|tua|utilizador|activ[ao]|efect\w+|objectos?)\b/gi)
})
if (covered.bases < 50 || covered.gems < 50 || covered.lines < 50) {
  throw new Error('Too little was translated: the files changed. Nothing was written.')
}
writeFileSync(output, `${everything}\n`)
console.log(`${Math.round(everything.length / 1024)} KB in ${path.relative(root, output)}`)
