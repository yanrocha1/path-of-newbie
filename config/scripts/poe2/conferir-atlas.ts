// Confere um arquivo do Atlas com a mesma leitura do app: node_modules/.bin/bun config/scripts/poe2/conferir-atlas.ts <arquivo>
import { readFileSync } from 'node:fs'
import {
  ATLAS_PACKAGE_MAX_BYTES,
  atlasWithin,
  readAtlasPackage
} from '../../../src/shared/poe2/atlas'

const written = readFileSync(process.argv[2] ?? 'atlas.json')
const read = readAtlasPackage(written.toString('utf8').replace(/^\uFEFF/, ''))
if (written.length > ATLAS_PACKAGE_MAX_BYTES) {
  console.error(`Recusado: passa de ${ATLAS_PACKAGE_MAX_BYTES} bytes`)
  process.exitCode = 1
} else if (read.ok) {
  for (const tree of atlasWithin(read.atlas, false)) {
    const nodes = Object.values(tree.nodes)
    const hidden = nodes.filter((node) => node.hides).length
    const own = <T extends { tree: string }>(all: readonly T[]): number =>
      all.filter((one) => one.tree === tree.id).length
    console.log(
      `${tree.id}: ${nodes.length} pontos (${hidden} com texto escondido), total ${tree.points}, rotas ${own(read.atlas.routes)}, trechos ${own(read.atlas.segments)}`
    )
  }
} else {
  console.error(`Recusado: ${read.problem}`)
  process.exitCode = 1
}
