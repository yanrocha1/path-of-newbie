// Every English text of the game the app can show: only these are worth translating.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

const json = (...parts) => JSON.parse(readFileSync(path.join(...parts), 'utf8'))
const QUOTED = /"((?:[^"\\]|\\.)*)"/g
const MOD_FILES = /^(?:Mod(?!Cache|Scalability|Map)|Essence|LiquidEmotions|VerisiumCrafts|CharmEmp)/
/** The names of the modifiers and the keys are not their lines. */
const NAMES = /(?:affix|name|group|type) = "[^"]*"|\["[^"]*"\] =/g
const TAGS = /^(?:\{[^}]*\})+/

const filled = (text) => text.replace(/\{\d\}/g, '1')

function* linesOfGem({ parts = [], more = [] }) {
  for (const { lines, quality = {} } of parts) {
    for (const list of [lines, quality.more, quality.lines]) {
      yield* (list ?? []).map(([text]) => text)
    }
  }
  for (const effect of more) {
    yield* linesOfGem(effect)
  }
}

/** The files with the sentences only one skill has, for the skills of the player's gems. */
export function skillTextFiles(engine) {
  const folder = 'specific_skill_stat_descriptions'
  const own = path.join(engine, 'StatDescriptions/Specific_Skill_Stat_Descriptions')
  const written = readdirSync(path.join(engine, 'Skills'))
    .filter((file) => /^(?:act|sup|other|minion)/.test(file))
    .map((file) => readFileSync(path.join(engine, 'Skills', file), 'utf8'))
  const scopes = written.flatMap((text) =>
    [...text.matchAll(/statDescriptionScope = "([^"]+)"/g)].map(([, scope]) => path.basename(scope))
  )
  return [...new Set(scopes)]
    .filter((scope) => existsSync(path.join(own, `${scope}.lua`)))
    .map((scope) => `${folder}/${scope.replace(/_(statset_\d+)$/, '/$1')}.json`)
}

export function usedTexts(root) {
  const tips = path.join(root, 'src/renderer/src/poe2/game-tip/data')
  const { bases } = json(tips, 'bases.json')
  const { gems } = json(tips, 'gems.json')
  const names = json(root, 'src/shared/poe2/build/game-names.json')
  const trees = readdirSync(path.join(root, 'resources/poe2-trees'))
    .filter((file) => /^\d/.test(file))
    .flatMap((file) => Object.values(json(root, 'resources/poe2-trees', file).nodes))
  const engine = path.join(root, 'resources/pob-engine/pob/src/Data')
  const records = Object.values(gems)
  const lines = new Set(trees.flatMap((node) => node.stats))
  const isName = (text) => names.bases.includes(text) || names.uniques.includes(text)
  const add = (written) => {
    const text = written.replace(TAGS, '')
    if (!isName(text) && !text.startsWith('--')) {
      lines.add(text)
    }
  }
  records.forEach((gem) => {
    for (const text of linesOfGem(gem)) {
      add(filled(text))
    }
  })
  Object.values(bases).forEach(({ implicit = [], charm }) =>
    [...implicit, ...(charm?.buff ?? [])].forEach(add)
  )
  for (const file of readdirSync(engine).filter((name) => MOD_FILES.test(name))) {
    const written = readFileSync(path.join(engine, file), 'utf8').replace(NAMES, '')
    for (const [, text] of written.matchAll(QUOTED)) {
      if (text.includes(' ')) {
        add(text.replaceAll('\\n', '\n'))
      }
    }
  }
  const uniqueFiles = path.join(engine, 'Uniques')
  for (const file of readdirSync(uniqueFiles).filter((name) => name.endsWith('.lua'))) {
    for (const line of readFileSync(path.join(uniqueFiles, file), 'utf8').split(/\r?\n/)) {
      const text = line.replace(TAGS, '')
      if (text.includes(' ') && !/^(?!Grants Skill|Bonded)[\w ]+:/.test(text)) {
        add(text)
      }
    }
  }
  // The names of what goes in a socket, which the item says apart from its lines.
  const runes = readFileSync(path.join(engine, 'ModRunes.lua'), 'utf8').matchAll(
    /^\t\["([^"]+)"\] = \{/gm
  )
  // "7 Mana, 2 Rage per second"
  const costs = records.flatMap(({ cost = [], more = [] }) =>
    [cost, ...more.map((effect) => effect.cost ?? [])]
      .flat()
      .flatMap((one) => (one ?? '').split(', '))
      .map((one) => one.replace(/^[\d.]+%? | per second$/g, ''))
  )
  const labels = records.flatMap(({ parts = [], more = [] }) => [
    ...[parts, ...more.map((effect) => effect.parts)].flat().map((part) => part.label),
    ...more.map((effect) => effect.name)
  ])
  // Some skills that only a piece gives are not among the gems.
  const granted = [...lines].flatMap(
    (line) => /^Grants Skill: (?:Level \S+ )?(.+)$/.exec(line)?.[1] ?? []
  )
  return {
    bases: new Set([...names.bases, ...[...runes].map(([, name]) => name)]),
    uniques: new Set(names.uniques),
    gems: new Set([...names.gems, ...Object.keys(gems)]),
    points: new Set(trees.map((node) => node.name)),
    words: new Set([
      ...records.flatMap(({ tags = '', type, needs = '' }) => [
        type,
        ...tags.split(', '),
        ...needs.split(', ')
      ]),
      ...labels,
      ...costs,
      ...granted,
      ...trees.map((node) => node.ascendancy),
      ...Object.values(bases).flatMap(({ type, sub = '' }) => [type, ...sub.split('/')])
    ]).difference(new Set([undefined, ''])),
    gemRecords: gems,
    effectAbouts: Object.fromEntries(
      records.flatMap(({ more = [] }) =>
        more.flatMap(({ name, about }) => (about ? [[name, about]] : []))
      )
    ),
    lines
  }
}
