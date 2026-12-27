/**
 * What the campaign's rewards can give at most, from the data of Path of Building kept in this
 * repository. Only the ids of the points and the sums are written: their names are spoilers.
 */
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const REPO_ROOT = path.resolve(import.meta.dirname, '..', '..', '..')
const POB = path.join(REPO_ROOT, 'resources', 'pob-engine', 'pob', 'src')
const OUT = path.join(REPO_ROOT, 'src', 'shared', 'poe2', 'build', 'campaign-rewards.json')

const GIVES = [
  [/^\+(\d+) to Strength$/, ['str']],
  [/^\+(\d+) to Dexterity$/, ['dex']],
  [/^\+(\d+) to Intelligence$/, ['int']],
  [/^\+(\d+)% to Fire Resistance$/, ['fire']],
  [/^\+(\d+)% to Cold Resistance$/, ['cold']],
  [/^\+(\d+)% to Lightning Resistance$/, ['lightning']],
  [/^\+(\d+)% to all Elemental Resistances$/, ['fire', 'cold', 'lightning']],
  [/^\+(\d+) to Spirit$/, ['spirit']],
  [/^(\d+)% increased maximum Mana$/, ['mana']],
  [/^\+(\d+) Charm Slot$/, ['charms']]
]

const read = (...parts) =>
  fs.readFileSync(path.join(POB, ...parts), 'utf8').replaceAll('\r\n', '\n')

/** What each option of a point gives; a point without options has one. */
function optionsOf(body) {
  return [...body.matchAll(/stats=\{\n([\s\S]*?)\n\t+\}/g)].flatMap(([, lines]) => {
    const texts = [...lines.matchAll(/\]="([^"]*)"/g)].map(([, text]) => text)
    const given = {}
    for (const text of texts) {
      for (const [pattern, stats] of GIVES) {
        const amount = Number(pattern.exec(text)?.[1] ?? 0)
        stats
          .filter(() => amount > 0)
          .forEach((stat) => (given[stat] = (given[stat] ?? 0) + amount))
      }
    }
    return texts.length > 0 ? [given] : []
  })
}

export function campaignRewards() {
  const most = { str: 0, dex: 0, int: 0, fire: 0, cold: 0, lightning: 0, spirit: 0 }
  const always = {}
  const perhaps = {}
  const tree = read('TreeData', '1_0', 'tree.lua')
  for (const [, id, body] of tree.matchAll(/\n\t\t\[(\d+)\]=\{\n([\s\S]*?)\n\t\t\}/g)) {
    if (!body.includes('isQuestReward=true')) {
      continue
    }
    const options = optionsOf(body)
    for (const stat of new Set(options.flatMap(Object.keys))) {
      const isSure = options.every((given) => stat in given)
      ;((isSure ? always : perhaps)[stat] ??= []).push(Number(id))
      if (stat in most) {
        most[stat] += Math.max(...options.map((given) => given[stat] ?? 0))
      }
    }
  }
  const penalty = /\{val=-(\d+),label="Endgame/.exec(read('Modules', 'ConfigOptions.lua'))
  // The file does not tell the option taken, so such a point only speaks for what no other gives.
  return { marks: { ...perhaps, ...always }, most, endPenalty: Number(penalty[1]) }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  fs.writeFileSync(OUT, `${JSON.stringify(campaignRewards(), null, 2)}\n`, 'utf8')
}
