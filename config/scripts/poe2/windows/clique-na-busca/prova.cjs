// Abre o app atrás de um jogo de mentira, sem ele nunca ter tido foco, e clica na busca por cima do jogo.
// A peça que abre a busca é a do app (show-over-game.ts). Sem ela, o clique traz a janela principal junto:
// a prova confere os dois, para não passar numa máquina onde o problema nem acontece.
// Uso: electron prova.cjs <sem|com> <show-over-game.cjs> <jogo-de-mentira.exe>
const { app, BrowserWindow, screen } = require('electron')
const { spawn } = require('node:child_process')
const { createInterface } = require('node:readline')
const { resolve } = require('node:path')

const [how, piece, program] = process.argv.slice(-3)
const wait = (ms) => new Promise((done) => setTimeout(done, ms))
const numberOf = (window) => String(window.getNativeWindowHandle().readBigInt64LE())
const page = (color) => `data:text/html,<body style="background:${color}">`

function openGame() {
  const game = spawn(program, [], { stdio: ['pipe', 'pipe', 'inherit'] })
  const said = createInterface({ input: game.stdout })[Symbol.asyncIterator]()
  const next = async () => (await said.next()).value.split(' ')
  const ask = (order) => {
    game.stdin.write(`${order}\n`)
    return next()
  }
  return { next, ask, end: () => game.stdin.write('sair\n') }
}

async function prove() {
  const { showOverGame } = require(resolve(piece))
  const game = openGame()
  const [, gameNumber] = await game.next()
  await wait(500)
  await game.ask('clicar 400 400')

  const main = new BrowserWindow({ width: 900, height: 600, show: false })
  await main.loadURL(page('red'))
  main.show()
  await wait(700)
  const { bounds } = screen.getPrimaryDisplay()
  // Como em src/main/poe2/windows/above-game.ts.
  const search = new BrowserWindow({
    ...bounds,
    show: false,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    type: 'toolbar',
    skipTaskbar: true,
    resizable: false
  })
  search.setAlwaysOnTop(true, 'screen-saver')
  await search.loadURL(page('rgba(0,80,0,0.7)'))

  const names = { [gameNumber]: 'jogo', [numberOf(main)]: 'app', [numberOf(search)]: 'busca' }
  const order = async () => {
    const [, front, ...all] = await game.ask('ordem')
    const above = all.flatMap((window) => names[window] ?? [])
    return `na frente: ${names[front] ?? 'outro'}; de cima para baixo: ${above.join(', ')}`
  }
  if (how === 'com') {
    showOverGame(search)
  } else {
    search.showInactive()
  }
  await wait(700)
  const opened = await order()
  await game.ask(`clicar ${Math.round(bounds.width / 2)} ${Math.round(bounds.height / 2)}`)
  const pressed = await order()
  game.end()
  console.log(`${how} o conserto, aberta: ${opened}`)
  console.log(`${how} o conserto, depois do clique: ${pressed}`)
  const below = how === 'com' ? 'busca, jogo, app' : 'busca, app, jogo'
  return (
    opened === 'na frente: jogo; de cima para baixo: busca, jogo, app' &&
    pressed === `na frente: busca; de cima para baixo: ${below}`
  )
}

function end(isRight) {
  console.log(
    isRight ? `${how} o conserto: como esperado` : `${how} o conserto: NÃO foi como esperado`
  )
  app.exit(isRight ? 0 : 1)
}
setTimeout(() => end(false), 30_000)
app.on('window-all-closed', () => {})
app
  .whenReady()
  .then(prove)
  .then(end, (error) => {
    console.error(error)
    end(false)
  })
