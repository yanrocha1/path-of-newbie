import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { lookAt } from './contradictions.test-support'
import { copiedText } from './copied-text.test-support'
import { collectionOf } from './wide-collection.test-support'
import { judged, type Looked } from './wide-report.test-support'

const {
  POE2_WIDE_KINDS: kinds = '',
  POE2_WIDE_ROUND: round = '1',
  POE2_WIDE_FOLDER: folder
} = process.env

// Many looks at the app for each piece: config/scripts/poe2/prova-grande.mjs keeps each part under a minute.
it(`looks at ${kinds}`, async () => {
  const all: Looked[] = []
  for (const item of collectionOf(kinds.split(','), Number(round))) {
    const { heard, contradictions } = await lookAt(item)
    const { id, kind, goal, fair, why, piece, copy } = item
    all.push({
      id,
      kind,
      goal,
      fair,
      why,
      ...copy,
      said: heard.card,
      trust: heard.worth?.is === 'range' ? `${heard.worth.trust}, ${heard.worth.why}` : '',
      ...judged(item, heard),
      searches: heard.searches,
      contradictions,
      text: copiedText(piece, copy)
    })
  }
  if (folder) {
    mkdirSync(folder, { recursive: true })
    writeFileSync(join(folder, `${kinds.split(',')[0]}.json`), JSON.stringify(all))
  }
  expect(all.length).toBeGreaterThan(0)
}, 120_000)
