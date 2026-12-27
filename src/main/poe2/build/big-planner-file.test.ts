import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { expect, it } from 'vitest'
import { buildSummary } from '../../../shared/poe2/build/build-summary'
import { phasesOf } from '../../../shared/poe2/build/phases'
import { getPobEngineResourcePaths } from '../engine/pob-engine-paths'
import { bigPlannerFile } from './big-planner-file.test-support'
import { plannerBuild } from './planner-build'
import { plannerGameDataReader } from './planner-game-data'
import { parsePob2Xml } from './pob-parser'

const KEPT = path.resolve(
  import.meta.dirname,
  '../../../renderer/src/poe2/build/big-planner-build.fixture-data.json'
)
const readGame = plannerGameDataReader(getPobEngineResourcePaths().pobRoot)

it('keeps the build of the pictures as the app reads the big file', async () => {
  const game = await readGame()
  const text = bigPlannerFile(game)
  expect(text.match(/"additional_text":"[^"]/g)).toHaveLength(84)
  const { xml, plan } = plannerBuild(text, game)
  expect(plan.unknown).toEqual({ points: 0, gems: 0, items: 0 })
  // 18 gems, 7 of the pieces, 3 points and 6 with no place: the repeated and the empty ones go.
  expect(plan.notes).toHaveLength(34)
  expect(new Set(plan.points.map(({ node }) => node)).size).toBe(150)
  const build = parsePob2Xml(xml, {
    kind: 'planner',
    importedAt: '2026-12-24T12:00:00.000Z',
    fileName: 'Bruxa_do_Brejo.build',
    plan
  })
  // With POE2_WRITE_BIG_BUILD=1 the kept copy is written again.
  if (process.env.POE2_WRITE_BIG_BUILD) {
    await writeFile(KEPT, `${JSON.stringify(build)}\n`)
  }
  expect(JSON.parse(await readFile(KEPT, 'utf8'))).toEqual(JSON.parse(JSON.stringify(build)))
})

it('gives the AI nothing the author wrote, in any stage', async () => {
  const { xml, plan } = plannerBuild(bigPlannerFile(await readGame()), await readGame())
  const build = parsePob2Xml(xml, {
    kind: 'planner',
    importedAt: '2026-12-24T12:00:00.000Z',
    fileName: 'Bruxa_do_Brejo.build',
    plan
  })
  expect(new Set(plan.notes.map(({ kind }) => kind)).size).toBeGreaterThan(2)
  const phases = phasesOf(build)
  expect(phases.length).toBeGreaterThan(1)
  // The engine's file is one more way to the AI.
  const told = [xml, ...phases.map(({ selection }) => buildSummary(build, { selection }))]
  const leaked = plan.notes.filter(({ text }) =>
    text.split('\n').some((line) => line.length > 12 && told.some((one) => one.includes(line)))
  )
  expect(leaked).toEqual([])
})
