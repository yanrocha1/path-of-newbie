import { spawn, spawnSync } from 'node:child_process'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { setTimeout as espera } from 'node:timers/promises'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { personFolders } from '../../../../src/main/poe2/game-files/allowed-folders'
import { ambienteDaPessoa } from './ambiente.mjs'
import { atalhoParaFora, linhaDeApagar, porQueParar } from './disco.mjs'
import { apagarSobras } from './sobras.mjs'
import { abrirSistema, familia, fecharMeus } from './sistema.mjs'

let pasta
const abertos = []
beforeEach(() => {
  pasta = realpathSync.native(mkdtempSync(join(tmpdir(), 'poe2-medir-teste-')))
})
afterEach(async () => {
  for (const um of abertos.splice(0)) {
    um.kill('SIGKILL')
  }
  await espera(200)
  rmSync(pasta, { recursive: true, force: true, maxRetries: 20, retryDelay: 200 })
})

const ESPERAR = 'setInterval(() => {}, 1000)'
const vivo = (pid) => {
  try {
    process.kill(pid, 0)
    // Num contêiner, quem já fechou pode ficar na lista sem ninguém que o recolha.
    return process.platform !== 'linux' || !/\) Z /.test(readFileSync(`/proc/${pid}/stat`, 'utf8'))
  } catch {
    return false
  }
}

it('leva o app instalado só à pessoa inventada, sem nenhum caminho de quem mede', () => {
  const dono = join(pasta, 'dono')
  const deles = join(pasta, 'medida')
  const env = {
    Path: [join(dono, 'bin'), join(pasta, 'sistema')].join(delimiter),
    UserProfile: dono,
    Home: dono,
    AppData: join(dono, 'AppData', 'Roaming'),
    LOCALAPPDATA: join(dono, 'AppData', 'Local'),
    HOMEPATH: dono,
    Temp: join(dono, 'tmp'),
    OneDrive: join(dono, 'OneDrive'),
    CODEX_HOME: join(dono, '.codex'),
    POE2_PERSON_USERPROFILE: dono
  }
  const saiu = ambienteDaPessoa(env, { pasta: deles, daPessoa: dono })
  expect(Object.entries(saiu).filter(([, valor]) => valor.includes(dono))).toEqual([])
  expect(saiu.Path).toBe(join(pasta, 'sistema'))

  const pastas = personFolders({
    documents: join(dono, 'Documents'),
    home: saiu.USERPROFILE,
    appData: saiu.ORCA_E2E_USER_DATA_DIR,
    env: saiu,
    isPackaged: true
  })
  expect(pastas.onlyInside).toBe(join(deles, 'pessoa'))
  expect(pastas.documents).toContain(join(deles, 'pessoa', 'Documents'))
  expect(pastas.documents.filter((um) => !um.startsWith(join(deles, 'pessoa')))).toEqual([])
})

it(
  'recusa medir com o jogo ou o app do dono abertos, e não os fecha',
  { timeout: 60_000 },
  async () => {
    for (const [nome, dito] of [
      ['PathOfExile_x64Steam', 'o jogo'],
      ['PathOfNewbie', 'o Path of Newbie']
    ]) {
      const copia = join(pasta, process.platform === 'win32' ? `${nome}.exe` : nome)
      copyFileSync(process.execPath, copia)
      const outro = spawn(copia, ['-e', ESPERAR], { stdio: 'ignore' })
      abertos.push(outro)
      await new Promise((abriu) => outro.once('spawn', abriu))
      const roteiro = spawnSync(
        process.execPath,
        [join(import.meta.dirname, 'medir.mjs'), `--app=${join(pasta, 'nunca-abre')}`],
        { encoding: 'utf8' }
      )
      expect(roteiro.status).toBe(1)
      expect(roteiro.stderr).toContain(`Feche ${dito} e rode de novo`)
      expect(vivo(outro.pid)).toBe(true)
      outro.kill('SIGKILL')
      await new Promise((fechou) => outro.once('exit', fechou))
    }
  }
)

it('fecha só o que abriu, e deixa outro programa igual', { timeout: 60_000 }, async () => {
  mkdirSync(join(pasta, 'sistema'))
  const sistema = abrirSistema(join(pasta, 'sistema'))
  const abrir = (codigo) => {
    const um = spawn(process.execPath, ['-e', codigo], { stdio: 'ignore' })
    abertos.push(um)
    return um
  }
  const outro = abrir(ESPERAR)
  // O filho não morre junto com o pai, como um ajudante que o app deixasse para trás.
  const app = abrir(
    `require('node:child_process').spawn(process.execPath, ['-e', ${JSON.stringify(ESPERAR)}], { detached: true, stdio: 'ignore' }).unref(); ${ESPERAR}`
  )
  let filho = null
  for (let vez = 0; vez < 100 && !filho; vez += 1) {
    await espera(100)
    filho = familia(await sistema.todos(), app.pid).find(({ pid }) => pid !== app.pid)
  }
  expect(vivo(filho.pid)).toBe(true)

  await fecharMeus(sistema, app)
  await espera(500)
  expect([vivo(app.pid), vivo(filho.pid), vivo(outro.pid)]).toEqual([false, false, true])
  await sistema.fechar()
})

it('só começa fora do disco do Windows e com espaço', () => {
  const com = (onde, livre = 6) =>
    porQueParar({ windows: 'C:\\', lugares: [{ nome: 'A pasta', onde }], livre, precisa: 5 })
  expect(com('c:\\projeto')).toContain('A pasta está no disco do Windows')
  expect(com('D:\\projeto', 4)).toContain('Libere espaço')
  expect(com('D:\\projeto')).toBe(null)
})

it('percebe a pasta que é atalho para fora do projeto, e a que está dentro de uma', () => {
  const [raiz, fora] = [join(pasta, 'projeto'), join(pasta, 'projeto-de-outro')]
  mkdirSync(join(raiz, 'dentro'), { recursive: true })
  mkdirSync(join(fora, 'cache'), { recursive: true })
  symlinkSync(fora, join(raiz, 'atalho'), 'junction')
  symlinkSync(join(raiz, 'dentro'), join(raiz, 'aqui'), 'junction')
  symlinkSync(join(pasta, 'sumiu'), join(raiz, 'solto'), 'junction')
  const de = (...partes) => atalhoParaFora(raiz, [join(raiz, ...partes)])?.la ?? null
  expect([de('dentro'), de('aqui'), de('nao-existe')]).toEqual([null, null, null])
  expect([de('atalho'), de('atalho', 'cache')]).toEqual([fora, join(fora, 'cache')])
  expect(de('solto')).toContain('sumiu')
})

it('escreve a linha de apagar com o caminho inteiro, ou nenhuma', () => {
  expect(linhaDeApagar("D:\\d'a&b,c$x\\out")).toBe(`cmd /c 'rmdir /s /q "D:\\d''a&b,c$x\\out"'`)
  expect(linhaDeApagar('D:\\a\u2019b')).toBe(`cmd /c 'rmdir /s /q "D:\\a\u2019\u2019b"'`)
  expect(linhaDeApagar('D:\\100%\\out')).toBe(null)
})

it('apaga só as pastas de medidas que caíram, e nenhuma com outra medida andando', () => {
  const minha = join(pasta, 'poe2-medir-Minha1')
  const sobra = join(pasta, 'poe2-medir-Sobra1')
  const outras = ['poe2-medir-teste-Abc123', 'poe2-medir-', 'fotos'].map((um) => join(pasta, um))
  for (const um of [minha, sobra, ...outras]) {
    mkdirSync(um)
  }
  apagarSobras(pasta, minha, [{ pid: 1, nome: 'node.exe', argumentos: 'node D:\\x\\medir.mjs' }])
  expect(existsSync(sobra)).toBe(true)
  apagarSobras(pasta, minha, [])
  expect([sobra, minha, ...outras].map((um) => existsSync(um))).toEqual([
    false,
    true,
    true,
    true,
    true
  ])
})

it('não toma por filho quem herdou o número de um processo já fechado', () => {
  const um = (pid, pai, inicio) => ({ pid, pai, inicio, argumentos: '' })
  const todos = [um(10, 1, 500), um(11, 10, 600), um(12, 10, 400)]
  expect(familia(todos, 10).map(({ pid }) => pid)).toEqual([10, 11])
})
