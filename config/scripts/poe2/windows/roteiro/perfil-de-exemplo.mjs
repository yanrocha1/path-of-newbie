// Põe no lugar os dados que uma versão deixou guardados para uma pessoa inventada.
//   node perfil-de-exemplo.mjs <versão> <pasta de dados do app>
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync
} from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { RAIZ } from './combinados.mjs'

const [versao, dados] = process.argv.slice(2)
if (existsSync(dados)) {
  throw new Error('já há dados do app nesta máquina: a prova não escreve por cima')
}
const exemplo = join(RAIZ, 'src/main/poe2/saved-data/examples', versao)
for (const item of readdirSync(exemplo, { recursive: true, withFileTypes: true })) {
  if (!item.isFile() || item.name === 'expected.json') {
    continue
  }
  const origem = join(item.parentPath, item.name)
  const destino = join(dados, relative(exemplo, origem))
  mkdirSync(dirname(destino), { recursive: true })
  if (item.name.endsWith('.gz')) {
    writeFileSync(destino.slice(0, -'.gz'.length), gunzipSync(readFileSync(origem)))
  } else {
    copyFileSync(origem, destino)
  }
}
