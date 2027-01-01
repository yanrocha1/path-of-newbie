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

async function oneCase(name, { hadFocus = false, before = () => {}, after = () => {}, reveal = (m) => m.show(), type = 'toolbar', click = true }) {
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
  reveal(main)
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
  after(main, whole)
  await wait(700)
  console.log(name, 'busca aberta', JSON.stringify(await order(main, whole)))
  const focused = []
  app.on('browser-window-focus', (_e, w) => focused.push(w === main ? 'app' : 'busca'))
  if (click) await say(`clicar ${Math.round(area.width / 2)} ${Math.round(area.height / 2)}`)
  const then = await order(main, whole)
  console.log(name, 'DEPOIS DO CLIQUE', JSON.stringify(then), 'focos', focused.join())
  app.removeAllListeners('browser-window-focus')
  whole.destroy(); main.destroy(); game.stdin.write('sair\n')
  await wait(500)
}
setTimeout(() => { console.log('sem resposta em 20 s'); app.exit(1) }, 20_000)
app.on('window-all-closed', () => {})
app.whenReady().then(async () => {
  try {
    const one = process.env.CASO
    const num = (w) => Number(id(w))
    const all = {
      nunca: {},
      zero: { before: () => console.log('zero devolveu', setActive(0), 'ativa', getActive()) },
      blur: { before: (m) => m.blur() },
      esconde: { before: (m) => { m.hide(); console.log('ativa escondida', getActive()); m.showInactive() } },
      desliga: { before: (m) => { m.setEnabled(false); console.log('ativa desligada', getActive()); m.setEnabled(true) } },
      'sem-foco-possivel': { before: (m) => { m.setFocusable(false); console.log('ativa', getActive()); m.setFocusable(true) } },
      'mostra-parado': { reveal: (m) => m.showInactive() },
      'mostra-parado-e-foca': { reveal: (m) => { m.showInactive(); m.focus() } },
      'busca-ativa': { after: (_m, w) => setActive(num(w)) }
    }
    await oneCase(one, all[one])
  } catch (e) { console.error(e); process.exitCode = 1 }
  app.exit(process.exitCode ?? 0)
})
