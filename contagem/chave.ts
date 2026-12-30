// Sorteia a chave do dono, entrega à Cloudflare e guarda na pasta pessoal: npm run chave
// Rodar de novo troca a chave, e a antiga deixa de valer.
import { spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { createRequire } from 'node:module'
import path from 'node:path'
import { keepKey } from './dono.ts'

function giveToCloudflare(key: string): boolean {
  const manifest = createRequire(import.meta.url).resolve('wrangler/package.json')
  const { status } = spawnSync(
    process.execPath,
    [path.join(path.dirname(manifest), 'bin', 'wrangler.js'), 'secret', 'put', 'CHAVE_DO_DONO'],
    // By its input: an argument would show in the list of open programs.
    { cwd: import.meta.dirname, input: `${key}\n`, stdio: ['pipe', 'inherit', 'inherit'] }
  )
  return status === 0
}

const isLocal = process.argv.includes('--local')
const key = randomBytes(32).toString('hex')
try {
  if (!isLocal && !giveToCloudflare(key)) {
    throw new Error(
      'A Cloudflare não aceitou. Rode "npx wrangler login" e "npm run publicar" antes.'
    )
  }
  console.log(`Chave guardada em ${keepKey(key, isLocal)}. Ela não aparece aqui nem no projeto.`)
} catch (error) {
  const isMissing = Object(error).code === 'MODULE_NOT_FOUND'
  console.error(
    isMissing
      ? 'Falta o programa da Cloudflare. Rode "npm install" dentro da pasta contagem.'
      : error instanceof Error
        ? error.message
        : 'Não deu certo.'
  )
  process.exitCode = 1
}
