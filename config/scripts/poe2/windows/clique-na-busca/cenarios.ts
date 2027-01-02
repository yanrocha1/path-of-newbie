// Abre a busca do app (whole-window, keyboard-return, rest-app) e o painel (panel-window) sobre um jogo de mentira, com a janela
// principal em cada estado, e clica, digita e fecha. A principal nunca pode passar à frente do jogo, e cada
// letra tem de cair onde a pessoa clicou.
//   electron cenarios.cjs <sem|com> <cena> <jogo-de-mentira.exe>
import { app, BrowserWindow, screen } from 'electron'
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { followKeyboard } from '../../../../../src/main/poe2/windows/keyboard-return'
import { createPanelGuard, type PanelGuard } from '../../../../../src/main/poe2/windows/panel-guard'
import { createPanelWindow } from '../../../../../src/main/poe2/windows/panel-window'
import { createWholeWindow } from '../../../../../src/main/poe2/windows/whole-window'
import { windowsInFront } from '../../../../../src/main/poe2/windows/windows-in-front'
import { proveStopped } from './painel-parado'

const [how, scene, program] = process.argv.slice(-3) as [string, string, string]
const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms))
const names: Record<string, string> = {}
const named = (window: BrowserWindow, name: string): BrowserWindow => {
  names[String(window.getNativeWindowHandle().readBigInt64LE())] = name
  return window
}
const page = (color: string): string => `data:text/html,<body style="background:${color}">`
/** Two fields that share the page: the left half and the right one. */
const FIELDS = `data:text/html,<style>input{position:fixed;top:0;height:100vh;width:50vw;border:0;background:rgba(0,80,0,.7)}</style><input id=a style=left:0><input id=b style=left:50vw>`
/** Counts the presses that reach it. */
const PRESSED = `data:text/html,<body style="background:rgba(0,0,80,.7)"><script>times=0;onmousedown=()=>times++</script>`
/** `sem` is without the fix: the proof has to see the defect where it is. */
const follow = (window: BrowserWindow): ReturnType<typeof followKeyboard> =>
  how === 'sem' ? followKeyboard(window, undefined, () => {}) : followKeyboard(window)
const NOBODY: PanelGuard = { watch: () => {}, isWell: () => true, rest: () => {} }
const over = {
  show: false,
  frame: false,
  type: 'toolbar',
  skipTaskbar: true,
  maximizable: false,
  minimizable: false,
  fullscreenable: false
}
// Como em src/main/poe2/windows/above-game.ts.
const clear = {
  ...over,
  transparent: true,
  backgroundColor: '#00000000',
  hasShadow: false,
  resizable: false,
  movable: false
}

function openGame(how: string[]) {
  const game = spawn(program, how, { stdio: ['pipe', 'pipe', 'inherit'] })
  const said = createInterface({ input: game.stdout })[Symbol.asyncIterator]()
  const next = async (): Promise<string[]> => (await said.next()).value.split(' ')
  const ask = (order: string): Promise<string[]> => {
    game.stdin.write(`${order}\n`)
    return next()
  }
  return { next, ask, end: () => game.stdin.write('sair\n') }
}

async function prove(): Promise<boolean> {
  const isHalf = scene === 'outra-tela' || scene === 'volta-ao-app'
  const { bounds } = screen.getPrimaryDisplay()
  const middle = Math.round(bounds.width / 2)
  const makeMain = async (): Promise<BrowserWindow> => {
    const place = isHalf ? { x: middle + 20, y: 100, width: 400, height: 400 } : {}
    const main = new BrowserWindow({ width: 900, height: 600, show: false, ...place })
    await named(main, 'app').loadURL(page('red'))
    return main
  }
  let main: BrowserWindow | null = null
  if (scene === 'ja-focado') {
    main = await makeMain()
    main.show()
    main.focus()
    await wait(500)
  }
  const game = openGame(isHalf ? ['meia'] : [])
  const gameNumber = (await game.next())[1]!
  names[gameNumber] = 'jogo'
  await wait(400)
  await game.ask('clicar 200 300')
  if (!main && scene !== 'nunca-criada') {
    main = await makeMain()
  }
  if (scene === 'aberto-minimizado') {
    main!.minimize()
  } else if (scene === 'maximizado') {
    main!.maximize()
  } else if (scene === 'sem-tomar-foco') {
    main!.showInactive()
  } else if (!['bandeja-nunca-visto', 'nunca-criada', 'ja-focado'].includes(scene)) {
    main!.show()
  }
  await wait(500)
  if (
    scene === 'minimizado' ||
    scene === 'minimizado-e-de-volta' ||
    scene === 'painel-minimizado'
  ) {
    main!.minimize()
    await wait(300)
  }
  if (scene === 'minimizado-e-de-volta') {
    main!.showInactive()
  } else if (scene === 'bandeja' || scene === 'painel-bandeja') {
    main!.hide()
  } else if (scene === 'duas-janelas') {
    const second = new BrowserWindow({ x: 300, y: 200, width: 700, height: 500, show: false })
    await named(second, 'segunda').loadURL(page('blue'))
    second.show()
  }
  await wait(300)

  let isRight = true
  const say = (what: string, isFine: boolean): void => {
    console.log(`  ${isFine ? 'certo ' : 'ERRADO'} ${what}`)
    isRight &&= isFine
  }
  const check = async (when: string, front: string): Promise<void> => {
    const [, first, ...all] = await game.ask('ordem')
    const above = all.flatMap((window) => names[window] ?? [])
    const overGame = above.slice(0, above.indexOf('jogo'))
    say(
      `${when}: na frente ${names[first!] ?? 'outro'}; ${above.join(', ')}`,
      above.includes('jogo') &&
        names[first!] === front &&
        !overGame.includes('app') &&
        !overGame.includes('segunda')
    )
  }
  let expected = ''
  const toGame = async (when: string, letters: string): Promise<void> => {
    await game.ask(`teclar ${letters}`)
    expected += letters
    const got = (await game.ask('letras'))[1] ?? ''
    say(`${when}: o jogo tem "${got}"`, got === expected)
  }
  const toField = async (window: BrowserWindow, field: string, letters: string): Promise<void> => {
    await game.ask(`teclar ${letters}`)
    const got = await window.webContents.executeJavaScript(
      `document.getElementById('${field}').value`
    )
    say(`campo ${field} tem "${got}"`, got === letters)
    const game_ = (await game.ask('letras'))[1] ?? ''
    say(`o jogo não recebeu: "${game_}"`, game_ === expected)
  }

  // De volta do minimizado, o Windows pode pôr o app mesmo na frente: a busca só abre com o jogo nela.
  if ((await game.ask('ordem'))[1] !== gameNumber) {
    await game.ask('clicar 6 6')
  }
  await check('antes', 'jogo')
  let drawn: BrowserWindow | null = null
  const found = { window: Number(gameNumber), place: bounds, hidesOthers: false }
  const panel = createPanelWindow({
    open: (place) => {
      drawn = named(new BrowserWindow({ ...place, ...clear, focusable: false }), 'painel')
      drawn.setAlwaysOnTop(true, 'screen-saver')
      void drawn.loadURL(PRESSED)
      return drawn
    },
    begins: () => {},
    game: {
      find: async () => found,
      isFront: (window: number) => windowsInFront()!.front() === window
    } as never,
    areaOf: () => bounds,
    cursor: () => screen.getCursorScreenPoint(),
    kept: () => ({ x: 20, y: 20, width: 400, height: 480 }),
    keep: () => {},
    tell: () => {},
    mayShow: () => true,
    tellHidden: () => {},
    changed: () => {},
    moved: () => {},
    guard: how === 'sem' ? NOBODY : createPanelGuard()
  })
  // Como a página do painel faz; em `sem` ninguém repara que ela parou.
  let isPageWell = true
  const talking = setInterval(() => (isPageWell || how === 'sem') && panel.heard(), 1000)
  talking.unref()
  const pressPanel = async (times: number): Promise<void> => {
    await game.ask('clicar 200 300')
    await check('clique no painel', 'jogo')
    const got = await drawn!.webContents.executeJavaScript('window.times')
    say(`o painel recebeu ${got} clique(s)`, got === times)
    await toGame('depois do clique no painel', 'g')
  }
  if (scene === 'painel-travado' || scene === 'painel-pagina-travada') {
    await proveStopped({
      stops: scene === 'painel-travado' ? 'app' : 'page',
      game,
      panel,
      page: () => drawn!.webContents,
      press: pressPanel,
      hushed: (isHushed) => void (isPageWell = !isHushed),
      say
    })
    game.end()
    return isRight
  }
  if (scene.startsWith('painel')) {
    await panel.toggle()
    await wait(800)
    await check('painel aberto', 'jogo')
    await toGame('painel aberto, sem clicar', 'p')
    await pressPanel(1)
    await pressPanel(2)
    await panel.toggle()
    await wait(300)
    await check('painel fechado', 'jogo')
    await toGame('painel fechado', 'f')
    if (scene !== 'painel-e-busca') {
      game.end()
      return isRight
    }
  }
  let search: BrowserWindow | null = null
  const whole = createWholeWindow({
    open: (place) => {
      search = named(new BrowserWindow({ ...place, ...clear }), 'busca')
      search.setAlwaysOnTop(true, 'screen-saver')
      void search.loadURL(FIELDS)
      return search
    },
    begins: () => {},
    game: {
      find: async () => found,
      isFront: (window: number) => windowsInFront()!.front() === window
    } as never,
    cursor: () => screen.getCursorScreenPoint(),
    areaOf: () => (isHalf ? { ...bounds, width: middle } : bounds),
    form: () => 'whole',
    aside: () => 0,
    keepAside: () => {},
    followKeyboard: follow,
    holdEscape: () => () => {},
    tellHidden: () => {},
    tell: () => {},
    mayShow: () => true,
    changed: () => {}
  })
  const width = isHalf ? middle : bounds.width
  const y = Math.round(bounds.height / 2)
  if (scene === 'fecha-sem-clicar') {
    await whole.open()
    await wait(800)
    whole.close()
    await wait(400)
    await check('fechada sem clicar', 'jogo')
  }
  for (let left = scene === 'tres-vezes' ? 3 : 1; left > 0; left -= 1) {
    await whole.open()
    await wait(800)
    await check('aberta', 'jogo')
    await toGame('aberta, sem clicar', 'z')
    if (scene === 'pagina-recarrega') {
      main!.webContents.reload()
      await wait(600)
    } else if (scene === 'principal-mostrada-depois') {
      main!.showInactive()
      await wait(400)
    } else if (scene === 'principal-ativada-depois') {
      main!.hide()
      main!.show()
      await wait(400)
    }
    await game.ask(`clicar ${Math.round(width * 0.4)} ${y}`)
    await check('clique na busca', 'busca')
    await toField(search!, 'a', 'ab')
    await game.ask(`clicar ${Math.round(width * 0.6)} ${y}`)
    await check('clique no outro campo', 'busca')
    await toField(search!, 'b', 'cd')
    whole.close()
    await wait(500)
    await check('fechada', 'jogo')
    await toGame('fechada', 'w')
  }
  if (scene === 'painel-e-busca') {
    await panel.toggle()
    await wait(800)
    await pressPanel(1)
    panel.close()
  }
  if (scene === 'volta-ao-app') {
    await game.ask(`clicar ${middle + 200} 300`)
    const front = (await game.ask('ordem'))[1]!
    say(`clique no app: na frente ${names[front] ?? 'outro'}`, names[front] === 'app')
    say('o app sabe que está na frente', main!.isFocused())
  }
  game.end()
  return isRight
}

function end(isRight: boolean): void {
  console.log(`RESULTADO ${how} ${scene}: ${isRight ? 'certo' : 'ERRADO'}`)
  app.exit(isRight ? 0 : 1)
}
setTimeout(() => {
  console.log('  demorou demais')
  end(false)
}, 50_000)
app.on('window-all-closed', () => {})
void app
  .whenReady()
  .then(prove)
  .then(end, (error) => {
    console.error(error)
    end(false)
  })
