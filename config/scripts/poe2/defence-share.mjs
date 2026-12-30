import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { build } from 'esbuild'

// node config/scripts/poe2/defence-share.mjs   prints from which percent of its best a piece asks 1 Divine
// Asks the trade site nothing: it reads docs/path-of-newbie/dados/anuncios.
const temporary = await mkdtemp(path.join(tmpdir(), 'defence-share-'))
try {
  const outfile = path.join(temporary, 'measure.mjs')
  await build({
    entryPoints: ['src/shared/poe2/trade/defence-share-measure.test-support.ts'],
    bundle: true,
    platform: 'node',
    format: 'esm',
    outfile
  })
  const { measured } = await import(pathToFileURL(outfile).href)
  process.stdout.write(measured())
} finally {
  await rm(temporary, { recursive: true, force: true })
}
