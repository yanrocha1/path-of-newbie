import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { build } from 'esbuild'

// node config/scripts/poe2/price-curve.mjs           prints how far the price curve is from real ads
// node config/scripts/poe2/price-curve.mjs starter   writes the curve that comes with the app
// Asks the trade site nothing: it reads docs/path-of-newbie/dados/anuncios.
const FOLDER = 'src/shared/poe2/price-curve'
const what = process.argv[2] ?? 'measure'
const temporary = await mkdtemp(path.join(tmpdir(), 'price-curve-'))
try {
  const outfile = path.join(temporary, 'table.mjs')
  await build({
    entryPoints: [`${FOLDER}/curve-table.test-support.ts`],
    bundle: true,
    platform: 'node',
    format: 'esm',
    outfile
  })
  const { written } = await import(pathToFileURL(outfile).href)
  const text = written(what)
  if (what === 'starter') {
    await writeFile(`${FOLDER}/starter-curve.json`, text)
  } else {
    process.stdout.write(text)
  }
} finally {
  await rm(temporary, { recursive: true, force: true })
}
