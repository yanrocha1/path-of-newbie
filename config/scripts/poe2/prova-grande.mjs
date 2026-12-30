// A prova grande do preço: node config/scripts/poe2/prova-grande.mjs
// Roda em partes de menos de um minuto e escreve o relatório na pasta temporária do computador, ou na
// que vier depois do comando. "--vez 2" sorteia outra coleção. Não fala com site nenhum.
// "--antes ARQUIVO" compara com o relatorio.json (ou o relatorio.md ao lado dele) de uma rodada anterior.
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '../../..')
const PARTS = [
  'wand,staff,quarterstaff,sceptre,bow,crossbow,spear,flail,claw,dagger',
  'talisman,trap,one-mace,two-mace,one-axe,two-axe,one-sword,two-sword',
  'body,helmet,gloves,boots,shield,buckler,focus,quiver',
  'ring,amulet,belt,jewel,flask,charm,tablet,waystone,relic'
]
const LONGEST_MS = 60_000

function stop(why) {
  console.error(why)
  process.exit(1)
}
/** Read before anything runs: it may be in the very folder this run writes to. */
function keptBefore(file) {
  if (!file) {
    return null
  }
  const from = resolve(file).replace(/\.md$/, '.json')
  if (!existsSync(from)) {
    stop(`Não achei ${from}.`)
  }
  const text = readFileSync(from, 'utf8')
  let kept = null
  try {
    kept = JSON.parse(text)
  } catch {
    // Said below, as for any other file.
  }
  if (!Array.isArray(kept?.items)) {
    stop(`${from} não é um relatório desta prova.`)
  }
  if (kept.round !== round) {
    stop(`O relatório anterior é da coleção ${kept.round}: rode com "--vez ${kept.round}".`)
  }
  return text
}

const args = process.argv.slice(2)
const taken = (name) => {
  const at = args.indexOf(name)
  const [, value] = at === -1 ? [] : args.splice(at, 2)
  if (at !== -1 && !value) {
    stop(`Falta dizer o valor depois de ${name}.`)
  }
  return value
}
const round = taken('--vez') ?? '1'
const before = keptBefore(taken('--antes'))
const folder = resolve(args[0] ?? join(tmpdir(), 'prova-grande'))
rmSync(join(folder, 'partes'), { recursive: true, force: true })
mkdirSync(folder, { recursive: true })
const beforeFile = join(folder, 'anterior.json')
if (before) {
  writeFileSync(beforeFile, before)
}

const run = (name, env) =>
  new Promise((done) => {
    const start = Date.now()
    const child = spawn(
      process.execPath,
      [
        'node_modules/vitest/vitest.mjs',
        'run',
        '--config',
        'config/vitest.prova-grande.config.ts',
        name
      ],
      {
        cwd: root,
        stdio: 'inherit',
        timeout: LONGEST_MS,
        env: { ...process.env, ORCA_BACKGROUND_LAUNCH: '1', ...env }
      }
    )
    child.on('close', (status, signal) => {
      console.log(`${name} ${Math.round((Date.now() - start) / 1000)} s`)
      if (status !== 0) {
        console.error(signal ? 'Passou de um minuto.' : 'Não terminou.')
        process.exit(1)
      }
      done()
    })
  })
// Two at a time: the computer may be doing something else.
for (let part = 0; part < PARTS.length; part += 2) {
  await Promise.all(
    PARTS.slice(part, part + 2).map((kinds) =>
      run('wide-proof.proof', {
        POE2_WIDE_KINDS: kinds,
        POE2_WIDE_ROUND: round,
        POE2_WIDE_FOLDER: join(folder, 'partes')
      })
    )
  )
}
await run('wide-report.proof', {
  POE2_WIDE_FOLDER: folder,
  POE2_WIDE_ROUND: round,
  ...(before && { POE2_WIDE_BEFORE: beforeFile })
})
const report = join(folder, 'relatorio.md')
if (!existsSync(report)) {
  process.exit(1)
}
if (before) {
  console.log(`\n${readFileSync(join(folder, 'comparacao.md'), 'utf8')}`)
}
console.log(report)
