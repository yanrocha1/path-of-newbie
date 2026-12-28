/**
 * Puts the options, what each point requires and its id in the log into the Atlas files the app already
 * has, without the clone generate-atlas.mjs needs. Both write the same.
 *   node config/scripts/poe2/apply-atlas-options.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { mark, tells } from './atlas-options/game-texts.mjs'
import { withOptions } from './atlas-options/join-options.mjs'

const FOLDER = path.resolve(import.meta.dirname, '../../../resources/poe2-atlas')
const LANGUAGES = ['en', 'pt-BR']

const [english, ...others] = LANGUAGES.map((language) =>
  JSON.parse(readFileSync(path.join(FOLDER, `${language}.json`), 'utf8'))
)
const inEnglish = new Map(
  english.trees.flatMap(({ nodes }) => nodes.map((node) => [node.id, node.name.text]))
)
// A name that tells since the last time the files were written hides there too.
const told = new Set(
  english.trees.flatMap(({ nodes }) =>
    nodes.filter(({ kind, name }) => kind !== 'start' && tells(name.text)).map(({ id }) => id)
  )
)

for (const atlas of [english, ...others]) {
  const trees = atlas.trees.map((tree) => ({
    ...tree,
    nodes: tree.nodes.map((node) => {
      const name = mark(node.name.text, node.name.safe === true && !told.has(node.id))
      return withOptions({ ...node, name }, atlas.language, { name: inEnglish.get(node.id) })
    })
  }))
  writeFileSync(
    path.join(FOLDER, `${atlas.language}.json`),
    `${JSON.stringify({ ...atlas, trees })}\n`
  )
  console.log(`${atlas.language}: ${trees.flatMap(({ nodes }) => nodes).length} points`)
}
