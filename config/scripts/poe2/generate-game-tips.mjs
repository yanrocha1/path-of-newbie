// Writes what the hints say of each base and gem, in English, from the Path of Building the app has.
// Usage: node config/scripts/poe2/generate-game-tips.mjs [folder of Path of Building for PoE 2]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { baseRecords } from './game-text/base-records.mjs'
import { gemRecords } from './game-text/gem-records.mjs'
import { StatLines } from './game-text/stat-lines.mjs'

const root = fileURLToPath(new URL('../../../', import.meta.url))
const [source = path.join(root, 'resources', 'pob-engine', 'pob')] = process.argv.slice(2)
const data = path.join(source, 'src', 'Data')
const version = /<Version number="([\d.]+)"/.exec(
  readFileSync(path.join(source, 'manifest.xml'), 'utf8')
)?.[1]
const output = path.join(root, 'src', 'renderer', 'src', 'poe2', 'game-tip', 'data')
mkdirSync(output, { recursive: true })

const all = {
  bases: baseRecords(data),
  gems: gemRecords(data, new StatLines(data))
}
if (!version || Object.keys(all.bases).length < 1500 || Object.keys(all.gems).length < 900) {
  throw new Error("The data's format changed.")
}
for (const [name, records] of Object.entries(all)) {
  const text = JSON.stringify({ source: `Path of Building ${version}`, [name]: records })
  writeFileSync(path.join(output, `${name}.json`), `${text}\n`)
  console.log(`${Object.keys(records).length} ${name}, ${Math.round(text.length / 1024)} KB`)
}
