// Experimento: quem fica por cima depois do primeiro clique na busca.
const { app, BrowserWindow, screen } = require('electron')
const { spawn } = require('node:child_process')
const { createInterface } = require('node:readline')
const koffi = require('koffi')
const user32 = koffi.load('user32.dll')
const getActive = user32.func('intptr_t __stdcall GetActiveWindow()')
const setActive = user32.func('intptr_t __stdcall SetActiveWindow(intptr_t w)')
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const id = (w) => String(w.getNativeWindowHandle().readBigInt64LE())
const html = (c) => `data:text/html,<body style="margin:0;background:${c}"><input style="margin:200px">`

async function oneCase(name, { hadFocus = false, before = () => {}, type = 'toolbar', click = true }) {
  const game = spawn(process.argv[process.argv.length - 1], [], { stdio: ['pipe', 'pipe', 'inherit'] })
  const lines = []
  const waiting = []
  createInterface({ input: game.stdout }).on('line', (l) => (waiting.length ? waiting.shift()(l) : lines.push(l)))
  const next = () => (lines.length ? Promise.resolve(lines.shift()) : new Promise((r) => waiting.push(r)))
  const say = (what) => (game.stdin.write(`${what}\n`), next())
  const gameId = (await next()).split(' ')[1]
  await wait(500)
  await say('clicar 400 400')
  const order = async (main, whole) => {
    const [, front, ...all] = (await say('ordem')).split(' ')
    const names = { [gameId]: 'jogo', [id(main)]: 'app', ...(whole && { [id(whole)]: 'busca' }) }
    return {
      naFrente: names[front] ?? front,
      deCimaParaBaixo: all.flatMap((w) => names[w] ?? []).join(' > '),
      ativaNoApp: names[String(getActive())] ?? String(getActive()),
      appDizFoco: main.isFocused()
    }
  }
  const main = new BrowserWindow({ width: 900, height: 600, show: false })
  await main.loadURL(html('red'))
  main.show()
  await wait(700)
  if (hadFocus) {
    await say('clicar 5 5')
    main.setAlwaysOnTop(true); main.setAlwaysOnTop(false); main.moveTop()
    const b = main.getBounds()
    await say(`clicar ${b.x + 300} ${b.y + 300}`)
    console.log(name, 'teve foco', JSON.stringify(await order(main)))
    await say('clicar 5 5')
  }
  console.log(name, 'app atras', JSON.stringify(await order(main)))
  const area = screen.getPrimaryDisplay().bounds
  const whole = new BrowserWindow({
    ...area, show: false, frame: false, transparent: true, backgroundColor: '#00000000', hasShadow: false,
    type, skipTaskbar: true, resizable: false, movable: false, maximizable: false, minimizable: false,
    fullscreenable: false
  })
  whole.setAlwaysOnTop(true, 'screen-saver')
  const ready = new Promise((r) => whole.once('ready-to-show', r))
  void whole.loadURL(html('rgba(0,80,0,0.7)'))
  await ready
  before(main, whole)
  whole.showInactive()
  await wait(700)
  console.log(name, 'busca aberta', JSON.stringify(await order(main, whole)))
  const focused = []
  app.on('browser-window-focus', (_e, w) => focused.push(w === main ? 'app' : 'busca'))
  if (click) await say(`clicar ${Math.round(area.width / 2)} ${Math.round(area.height / 2)}`)
  const after = await order(main, whole)
  console.log(name, 'DEPOIS DO CLIQUE', JSON.stringify(after), 'focos', focused.join())
  app.removeAllListeners('browser-window-focus')
  whole.destroy(); main.destroy(); game.stdin.write('sair\n')
  await wait(500)
}
app.on('window-all-closed', () => {})
app.whenReady().then(async () => {
  try {
    await oneCase('1-nunca-teve-foco', {})
    await oneCase('2-ja-teve-foco', { hadFocus: true })
    await oneCase('3-SetActiveWindow-zero', { before: () => console.log('devolveu', setActive(0)) })
    await oneCase('4-SetActiveWindow-busca', { before: (_m, w) => setActive(Number(id(w))) })
    await oneCase('5-main-blur', { before: (m) => m.blur() })
    await oneCase('6-repete-nunca', {})
  } catch (e) { console.error(e); process.exitCode = 1 }
  app.exit(process.exitCode ?? 0)
})
