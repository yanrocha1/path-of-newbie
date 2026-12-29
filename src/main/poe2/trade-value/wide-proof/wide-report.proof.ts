import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { comparison, type Kept } from './wide-comparison.test-support'
import { wideReport, type Looked } from './wide-report.test-support'

const {
  POE2_WIDE_FOLDER: folder = '',
  POE2_WIDE_ROUND: round = '1',
  POE2_WIDE_BEFORE: before
} = process.env

/** Line endings aside, that Git changes on Windows. */
function proofNow(): string {
  const hash = createHash('sha256')
  for (const place of ['.', '../price-proof']) {
    const from = join(import.meta.dirname, place)
    for (const name of readdirSync(from).toSorted()) {
      hash.update(name).update(readFileSync(join(from, name), 'utf8').replaceAll('\r', ''))
    }
  }
  return hash.digest('hex')
}

it('puts the parts together', () => {
  const parts = join(folder, 'partes')
  const items = readdirSync(parts).flatMap((name): readonly Looked[] =>
    JSON.parse(readFileSync(join(parts, name), 'utf8'))
  )
  const now: Kept = { round, proof: proofNow(), items }
  const report = wideReport(items)
  if (before) {
    const old: Kept = JSON.parse(readFileSync(before, 'utf8'))
    const compared = comparison(old, now)
    writeFileSync(join(folder, 'comparacao.md'), `${compared}\n`)
    writeFileSync(join(folder, 'relatorio.md'), `${compared}\n${report}\n`)
  } else {
    writeFileSync(join(folder, 'relatorio.md'), `${report}\n`)
  }
  writeFileSync(join(folder, 'relatorio.json'), JSON.stringify(now))
  expect(new Set(items.map(({ id }) => id)).size).toBe(items.length)
})
