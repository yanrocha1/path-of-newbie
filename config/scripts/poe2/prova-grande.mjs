// A prova grande do preço: node config/scripts/poe2/prova-grande.mjs
// Roda em partes de menos de um minuto e escreve o relatório na pasta temporária do computador, ou na
// que vier depois do comando. "--vez 2" sorteia outra coleção. Não fala com site nenhum.
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, rmSync } from 'node:fs'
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

const args = process.argv.slice(2)
const at = args.indexOf('--vez')
const [, round = '1'] = at === -1 ? [] : args.splice(at, 2)
const folder = resolve(args[0] ?? join(tmpdir(), 'prova-grande'))
rmSync(join(folder, 'partes'), { recursive: true, force: true })
mkdirSync(folder, { recursive: true })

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
await run('wide-report.proof', { POE2_WIDE_FOLDER: folder })
const report = join(folder, 'relatorio.md')
if (!existsSync(report)) {
  process.exit(1)
}
console.log(report)
