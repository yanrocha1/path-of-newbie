// Conferência do PR 100: a busca de verdade (whole-window, keyboard-return, show-over-game) em vários estados da janela principal.
import { app, BrowserWindow, screen } from 'electron'
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { followKeyboard } from '../../../../../../src/main/poe2/windows/keyboard-return'
import { askOwnActive, showOverGame } from '../../../../../../src/main/poe2/windows/show-over-game'
import { createWholeWindow } from '../../../../../../src/main/poe2/windows/whole-window'
import { windowsInFront } from '../../../../../../src/main/poe2/windows/windows-in-front'

const [how, scene, program] = process.argv.slice(-3) as [string, string, string]
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))
const num = (w: BrowserWindow) => String(w.getNativeWindowHandle().readBigInt64LE())
const page = (c: string) => `data:text/html,<body style="background:${c}">`
const own = askOwnActive()
const tell = (when: string) => console.log(`  ativa no app ${when}: ${names[String(own?.active())] ?? own?.active()}; na frente: ${names[String(own?.front())] ?? own?.front()}`)
const show = (w: BrowserWindow) => {
  tell('antes de mostrar')
  if (how === 'passos') {
    const { load } = require('koffi')
    const u = load('user32.dll'), k = load('kernel32.dll')
    const create = u.func('intptr_t __stdcall CreateWindowExW(uint32_t more, str16 kind, str16 title, uint32_t style, int x, int y, int width, int height, intptr_t owner, intptr_t menu, intptr_t program, intptr_t given)')
    const activate = u.func('intptr_t __stdcall SetActiveWindow(intptr_t window)'), destroy = u.func('bool __stdcall DestroyWindow(intptr_t window)')
    const error = k.func('uint32_t __stdcall GetLastError()')
    const passing = create(0x80, 'STATIC', '', 0x80000000, -32000, -32000, 1, 1, 0, 0, 0, 0)
    names[String(passing)] = 'passageira'
    console.log('  criou:', passing, 'erro', error())
    console.log('  SetActiveWindow deu:', activate(passing), 'erro', error())
    tell('depois de ativar a passageira')
    console.log('  destruiu:', destroy(passing))
    tell('depois de destruir a passageira')
    w.showInactive()
  } else if (how === 'com') {
    showOverGame(w)
  } else {
    w.showInactive()
  }
  tell('logo depois')
  setTimeout(() => tell('meio segundo depois'), 500)
}
const names: Record<string, string> = {}
const over = { show: false, frame: false, transparent: true, backgroundColor: '#00000000', hasShadow: false, type: 'toolbar', skipTaskbar: true, resizable: false, movable: false, maximizable: false, minimizable: false, fullscreenable: false }

async function prove(): Promise<boolean> {
  const isHalf = scene === 'outra-tela'
  const isFocusedFirst = scene === 'ja-focado'
  const makeMain = async (bounds = {}) => {
    const main = new BrowserWindow({ width: 900, height: 600, show: false, ...bounds })
    names[num(main)] = 'app'
    await main.loadURL(page('red'))
    return main
  }
  let main: BrowserWindow | null = null
  if (isFocusedFirst) {
    main = await makeMain()
    main.show()
    main.focus()
    await wait(500)
    console.log('  focado antes do jogo:', main.isFocused())
  }
  const game = spawn(program, isHalf ? ['meia'] : [], { stdio: ['pipe', 'pipe', 'inherit'] })
  const said = createInterface({ input: game.stdout })[Symbol.asyncIterator]()
  const next = async () => (await said.next()).value.split(' ') as string[]
  const ask = (o: string) => (game.stdin.write(`${o}\n`), next())
  const gameNumber = (await next())[1]!
  names[gameNumber] = 'jogo'
  await wait(500)
  await ask('clicar 200 300')
  for (let n = 0; n < 3 && (await ask('ordem'))[1] !== gameNumber; n += 1) {
    console.log('  outra na frente:', (await ask('tirar')).join(' '))
    await ask('clicar 200 300')
  }
  const { bounds } = screen.getPrimaryDisplay()
  if (!main && scene !== 'nunca-criada') {
    main = await makeMain(isHalf ? { x: Math.round(bounds.width / 2) + 20, y: 100, width: 400, height: 400 } : {})
  }
  switch (scene) {
    case 'aberto-minimizado': main!.minimize(); break
    case 'bandeja-nunca-visto': case 'nunca-criada': case 'ja-focado': break
    case 'maximizado': main!.maximize(); break
    case 'sem-tomar-foco': main!.showInactive(); break
    default: main!.show()
  }
  await wait(600)
  if (scene === 'minimizado') main!.minimize()
  if (scene === 'bandeja') main!.hide()
  if (scene === 'minimizado-e-de-volta') { main!.minimize(); await wait(400); main!.showInactive() }
  if (scene === 'duas-janelas') {
    const second = new BrowserWindow({ x: 300, y: 200, width: 700, height: 500, show: false })
    names[num(second)] = 'segunda'
    await second.loadURL(page('blue'))
    second.show()
  }
  await wait(400)
  // O jogo na frente, como a busca exige para abrir.
  const order = async () => {
    const [, front, ...all] = await ask('ordem')
    return { front: names[front!] ?? 'outro', above: all.flatMap((w) => names[w] ?? []) }
  }
  const say = (when: string, { front, above }: { front: string; above: string[] }) => console.log(`  ${when}: na frente ${front}; ${above.join(', ')}`)
  const before = await order()
  say('antes', before)
  if (before.front !== 'jogo') {
    await ask('clicar 6 6')
    say('jogo clicado', await order())
  }
  const ours = ['app', 'segunda']
  let isRight = true
  const check = (when: string, now: { front: string; above: string[] }, front: string) => {
    say(when, now)
    const at = now.above.indexOf('jogo')
    const raised = now.above.slice(0, at).filter((one) => ours.includes(one))
    const isFine = at >= 0 && now.front === front && (isHalf ? now.above.indexOf('app') > at : raised.length === 0)
    if (!isFine) console.log(`  ^ ERRADO: ${when}`)
    isRight &&= isFine
  }
  let mini: BrowserWindow | null = null
  if (scene.startsWith('mini')) {
    mini = new BrowserWindow({ ...over, transparent: false, x: 20, y: 20, width: 380, height: 340 } as never)
    mini.setAlwaysOnTop(true, 'screen-saver')
    names[num(mini)] = 'mini'
    const follows = followKeyboard(mini)
    await mini.loadURL(page('green'))
    show(mini)
    follows.look()
    await wait(500)
    if (scene === 'mini') {
      await ask('clicar 200 200')
      check('clique na mini', await order(), 'mini')
      await ask('clicar 600 600')
      check('de volta ao jogo', await order(), 'jogo')
    }
  }
  const whole = createWholeWindow({
    open: (place) => {
      const w = new BrowserWindow({ ...place, ...over } as never)
      w.setAlwaysOnTop(true, 'screen-saver')
      names[num(w)] = 'busca'
      void w.loadURL(page('rgba(0,80,0,0.7)'))
      return w
    },
    begins: () => {},
    game: {
      find: async () => ({ window: Number(gameNumber), place: bounds, hidesOthers: false }),
      isFront: (w: number) => windowsInFront()!.front() === w
    } as never,
    cursor: () => screen.getCursorScreenPoint(),
    areaOf: () => (isHalf ? { ...bounds, width: Math.round(bounds.width / 2) } : bounds),
    form: () => 'whole', aside: () => 0, keepAside: () => {}, followKeyboard,
    holdEscape: () => () => {}, tellHidden: () => {}, tell: () => {}, mayShow: () => true, show, changed: () => {}
  })
  const x = Math.round(bounds.width / (isHalf ? 4 : 2)), y = Math.round(bounds.height / 2)
  const rounds = scene === 'tres-vezes' ? 3 : 1
  if (scene === 'fecha-sem-clicar') {
    await whole.open(); await wait(900)
    whole.close(); await wait(500)
    check('fechada sem clicar', await order(), 'jogo')
  }
  for (let n = 0; n < rounds; n += 1) {
    console.log('  abriu:', await whole.open()); await wait(900)
    check('aberta', await order(), 'jogo')
    if (scene === 'pagina-recarrega') { main!.webContents.reload(); await wait(700) }
    if (scene === 'principal-mostrada-depois') { main!.showInactive(); await wait(500); say('principal mostrada', await order()) }
    await ask(`clicar ${x} ${y}`)
    check('clique na busca', await order(), 'busca')
    await ask(`clicar ${x + 40} ${y + 40}`)
    check('segundo clique', await order(), 'busca')
    whole.close(); await wait(600)
    check('fechada', await order(), 'jogo')
  }
  if (scene === 'mini-e-busca') {
    await ask('clicar 200 200')
    check('clique na mini depois', await order(), 'mini')
  }
  game.stdin.write('sair\n')
  return isRight
}
const end = (isRight: boolean) => { console.log(`RESULTADO ${how} ${scene}: ${isRight ? 'certo' : 'ERRADO'}`); app.exit(isRight ? 0 : 1) }
setTimeout(() => { console.log('  demorou demais'); end(false) }, 40_000)
app.on('window-all-closed', () => {})
void app.whenReady().then(prove).then(end, (e) => { console.error(e); end(false) })
