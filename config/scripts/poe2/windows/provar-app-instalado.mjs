#!/usr/bin/env node
// Conversa com o Path of Newbie já aberto e prova duas coisas: o motor calcula uma build, e a pessoa
// pergunta e lê a resposta do OpenCode, do Claude e do ChatGPT, cada um aberto na casa do app; nos dois
// últimos, só depois de entrar na conta. O provar-instalador.ps1 abre o app com programas de mentira no lugar das IAs e depois confere o
// que eles receberam. Aqui só se aperta o que a pessoa aperta.
// Só ler a lista de modelos já abre os dois programas, então cada um vem com a marca (expressão regular)
// do que ele recebe numa conversa de verdade, e só vale o que abrir depois do Enter.
//   node provar-app-instalado.mjs <porta de inspeção> <pasta dos registros> <marca do claude> <marca do codex> <marca do opencode> <pasta de dados do app>
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { deflateSync } from 'node:zlib'
import { windowOfApp } from './janela-do-app.mjs'

const [portText, recordsFolder, claudeMark, codexMark, openCodeMark, appData] =
  process.argv.slice(2)
if (!appData) {
  throw new Error(
    'faltou a pasta dos registros, a marca de cada conversa ou a pasta de dados do app'
  )
}
const port = Number(portText)
const root = resolve(import.meta.dirname, '../../../..')
let failures = 0
const check = (ok, text) => {
  console.log(`${ok ? 'ok   ' : 'FALHA'} ${text}`)
  failures += ok ? 0 : 1
}

const inWindow = await windowOfApp(port)

const NICKNAME = 'Pessoa de Mentira'

/**
 * Walks the step by step to its end the way a person does, and returns the steps it saw. The fake AIs
 * are already on the PC, so the connector is only waited for, never downloaded.
 */
const WALK = `
  const write = async (selector, words) => {
    const box = await find(selector, /^/)
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(box, words)
    box.dispatchEvent(new Event('input', { bubbles: true }))
    await wait(300)
  }
  // The language, the spoilers and the name are behind a button of the first steps.
  const basics = async () => {
    await click('.setup button', /^(Idioma e spoilers|Language and spoilers)/)
    const list = await find('dialog[open] select', /./)
    const portuguese = [...list.options].find((option) => /^Português/.test(option.text))
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(list, portuguese.value)
    list.dispatchEvent(new Event('change', { bubbles: true }))
    await wait(500)
    await write('dialog[open] input:not([type])', '${NICKNAME}')
    document.querySelector('dialog[open]').close()
    await wait(300)
  }
  const walk = async (ai) => {
    const seen = []
    for (let turn = 0; turn < 80; turn += 1) {
      const setup = document.querySelector('.setup')
      if (!setup) return seen
      const step = setup.dataset.step
      if (seen.at(-1) !== step) seen.push(step)
      if (step === 'want') {
        await basics()
        await click('.setup-two button', /^Criar meu assistente/)
        continue
      }
      if (step === 'bot') await write('.setup-bot input:not([type])', 'Botinho')
      if (step === 'ai') await click('.setup label', new RegExp('^' + ai))
      if (step === 'connector') await wait(500)
      else {
        setup.querySelector('main > footer > button').click()
        await wait(500)
      }
    }
    throw new Error('o passo a passo não terminou: ' + seen.join(', '))
  }
`

async function firstOpening() {
  const seen = await inWindow(`${WALK}
    await find('.setup-two button', /./)
    return walk('Claude')
  `)
  // Only the account may be left out: what the program already says is not asked.
  const asked = seen.filter((step) => step !== 'connector' && step !== 'account').join(', ')
  check(
    asked === 'want, ai, bot, character, told, play, ready',
    `primeira abertura: ${seen.join(', ')}`
  )
  const greeted = await inWindow(`
    await click('.po-bar button', /^Ajustes/)
    await click('nav button', /^Seu perfil/)
    const kept = [...document.querySelectorAll('dialog input')].some(({ value }) => value === '${NICKNAME}')
    await click('dialog[open] button', /^Fechar/)
    return kept
  `)
  check(greeted, 'o app guardou o nome que a pessoa escreveu')
}

/** The build the engine's own tests use. */
function exampleBuild() {
  const tests = readFileSync(join(root, 'src/main/poe2/engine/pob-engine.test.ts'), 'utf8')
  const xml = /SAMPLE_RANGER_XML = `([\s\S]*?)`/.exec(tests)?.[1]
  if (!xml) {
    throw new Error('não achei a build de exemplo nos testes do motor')
  }
  return deflateSync(Buffer.from(xml)).toString('base64url')
}

async function engineCalculates() {
  const { imported, result } = await inWindow(`
    const imported = await window.api.poe2Build.importCode(${JSON.stringify(exampleBuild())})
    const result = await window.api.poe2Engine.selectPhase({
      spec: 1, itemSet: 1, skillSet: 1, configSet: 1, level: 45, mainSocketGroup: 1
    })
    return { imported: imported.ok, result }
  `)
  check(imported === true, 'build de exemplo lida')
  const life = result.stats?.resources.life ?? 0
  const damage = result.stats?.offence.totalDps ?? 0
  check(
    result.status === 'calculated' && life > 400 && damage > 0,
    `motor calculou: vida ${life}, dano/s ${Math.round(damage)}${result.reason ? ` (${result.reason})` : ''}`
  )
}

/**
 * The choice of AI opens from a button beside the question whose words change with the model, so each
 * button there that opens a panel is tried until one shows the AI. Leaves with that AI marked as chosen.
 */
const CHOOSE = `
  const choose = async (ai) => {
    const tile = () => named('[role="group"] button[aria-pressed]', new RegExp('^' + ai))
    const show = async () => {
      for (let turn = 0; turn < 40; turn += 1) {
        for (const opener of document.querySelectorAll('form button[aria-haspopup="dialog"]')) {
          opener.click()
          await wait(300)
          if (tile()) return opener
          opener.click()
          await wait(100)
        }
        await wait(250)
      }
      throw new Error('não achei onde escolher ' + ai + ' em: ' + document.body.innerText.slice(0, 300))
    }
    await show()
    tile().click()
    await wait(1000)
    const opener = await show()
    const chosen = tile().ariaPressed === 'true'
    opener.click()
    await wait(300)
    if (!chosen) throw new Error('a conversa não passou para ' + ai)
  }
`

/** What the fake program wrote down each time the app opened it: how it was called and what it received. */
function records(program) {
  const files = existsSync(recordsFolder) ? readdirSync(recordsFolder) : []
  return files
    .filter((file) => file.startsWith(`${program}-`) && file.endsWith('.txt'))
    .map((file) => {
      const [called, ...rest] = readFileSync(join(recordsFolder, file), 'utf8').split('\n')
      const received = rest.map((line) => {
        const cut = line.indexOf('=')
        return [line.slice(0, cut).toUpperCase(), line.slice(cut + 1)]
      })
      return { called, env: Object.fromEntries(received) }
    })
}

async function until(seconds, ready) {
  for (let turn = 0; turn < seconds * 2; turn += 1) {
    if (await ready()) {
      return true
    }
    await wait(500)
  }
  return false
}

// The fake program looks for these words before it answers.
const QUESTION = 'oi da prova'

const pressEnter = () =>
  inWindow(`
    const enter = { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true }
    ;(await find('textarea', /^Pergunte/)).dispatchEvent(new KeyboardEvent('keydown', enter))
  `)
const screen = () => inWindow(`return ': ' + document.body.innerText.slice(0, 700)`)
const typed = () => inWindow(`return (await find('textarea', /^Pergunte/)).value`)

/** The person's own way in: the button, the page in the browser (the fake program waits), the account. */
async function signIn({ name, program, home, loginFile }) {
  await inWindow(`
    await click('button', /^Entrar na conta do ${name}/)
    await find('button', /^Abrir de novo/)
  `)
  const email = `${program}@mentira.exemplo`
  // The button with the account in use says whose it is, also while it only shows the limit.
  const known = () =>
    inWindow(`return [...document.querySelectorAll('button')].some(
      (button) => button.ariaLabel?.startsWith('${name}. ${email} ')
    )`)
  check(!(await known()), `com a página do ${name} aberta, ainda não há conta`)
  // Time for a browser to show up, were one opened.
  await wait(2000)
  writeFileSync(join(dirname(recordsFolder), `autorizou-${program}.txt`), '')
  const recognized = await until(30, async () => {
    const asks = await inWindow(
      `return Boolean(named('button', /^(Entrar na conta do ${name}|Abrir de novo|Cancelar)/))`
    )
    return !asks && (await known())
  })
  const seen = recognized ? '' : await screen()
  check(recognized, `depois de autorizar, o app reconheceu a conta do ${name}${seen}`)
  const homes = records(program).map(({ env }) => env[home])
  check(
    homes.some((given) => given && inApp(given) && existsSync(join(given, loginFile))),
    `o login do ${name} ficou na casa que o app deu`
  )
}

const inApp = (folder) =>
  `${resolve(folder)}${sep}`.toLowerCase().startsWith(`${resolve(appData)}${sep}`.toLowerCase())

/** Every opening counts, not only the conversation: reading the models already could use a login. */
function checkHouse({ name, program, home }) {
  const wrong = records(program).flatMap(({ called, env }) =>
    ['USERPROFILE', 'HOME', home]
      .filter((key) => !env[key] || !inApp(env[key]))
      .map((key) => `${key}=${env[key]} em ${called.slice(0, 80)}`)
  )
  check(wrong.length === 0, `a casa que o ${name} recebeu é sempre a do app ${wrong.join('; ')}`)
}

async function askAi(ai) {
  const { name, program, mark, loginFile } = ai
  const conversations = () => records(program).filter(({ called }) => mark.test(called)).length
  await inWindow(`${CHOOSE}
    await choose('${name}')
    const box = await find('textarea', /^Pergunte/)
    box.focus()
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(box, '${QUESTION}')
    box.dispatchEvent(new Event('input', { bubbles: true }))
    await wait(500)
  `)
  if (loginFile) {
    await pressEnter()
    await wait(5000)
    check(conversations() === 0, `sem conta, a pergunta não abriu conversa com ${name}`)
    check((await typed()) === QUESTION, `sem conta, o texto da pergunta para ${name} ficou`)
    await signIn(ai)
    check((await typed()) === QUESTION, `depois de entrar, o texto para ${name} continua lá`)
  }
  check(conversations() === 0, `antes da pergunta, nenhuma conversa com ${name}`)
  await pressEnter()
  const opened = await until(30, () => conversations() > 0)
  check(opened, `a pergunta abriu a conversa com ${name}`)
  const answer = `Resposta de mentira do ${program}: ouvi a pergunta`
  const shown = () => inWindow(`return document.body.innerText.includes('${answer}')`)
  const answered = await until(30, shown)
  check(answered, `a resposta do ${name} apareceu na tela${answered ? '' : await screen()}`)
  checkHouse(ai)
}

try {
  await firstOpening()
  await engineCalculates()
  // The conversation begins closed, and the bot in the bar opens it.
  await inWindow(
    `if (!document.querySelector('.shell.talking')) await click('.po-bar .po-bot-button', /./)`
  )
  // Free: there is no account to sign in to.
  await askAi({
    name: 'OpenCode',
    program: 'opencode',
    mark: new RegExp(openCodeMark),
    home: 'XDG_DATA_HOME'
  })
  await askAi({
    name: 'Claude',
    program: 'claude',
    mark: new RegExp(claudeMark),
    home: 'CLAUDE_CONFIG_DIR',
    loginFile: '.credentials.json'
  })
  await askAi({
    name: 'ChatGPT',
    program: 'codex',
    mark: new RegExp(codexMark),
    home: 'CODEX_HOME',
    loginFile: 'auth.json'
  })
} catch (error) {
  check(false, error.message)
}
process.exit(failures ? 1 : 0)
