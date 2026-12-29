import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { wideReport, type Looked } from './wide-report.test-support'

const folder = process.env.POE2_WIDE_FOLDER ?? ''

it('puts the parts together', () => {
  const parts = join(folder, 'partes')
  const all = readdirSync(parts).flatMap((name): readonly Looked[] =>
    JSON.parse(readFileSync(join(parts, name), 'utf8'))
  )
  writeFileSync(join(folder, 'relatorio.md'), `${wideReport(all)}\n`)
  expect(new Set(all.map(({ id }) => id)).size).toBe(all.length)
})
