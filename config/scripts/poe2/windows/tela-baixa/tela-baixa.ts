// Abre a busca por cima do jogo (a janela e a página do app, com um item inventado) sobre um jogo de mentira
// e confere, na tela de verdade, que nada fica cortado: clica na beirada de Buscar e no X. Sem site nenhum.
//   electron out/main/tela-baixa.cjs <nome> <largura>x<altura> <PathOfExileSteam.exe> <pasta das fotos>
import { app, BrowserWindow, ipcMain, screen } from 'electron'
import { spawn } from 'node:child_process'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { desktopRendererHtmlPath } from '../../../../../src/main/window/desktop-bundle-paths'
import { wholeSearch } from '../../../../../src/main/poe2/windows/whole-search'
import { savedWindows, saveWindows } from '../../../../../src/main/poe2/windows/windows-store'
import {
  FOUND,
  linesIn,
  SEARCHED_CARD
} from '../../../../../src/renderer/src/poe2/settings/example-copy'
import type { CopiedItemCard } from '../../../../../src/shared/poe2/copied-item'
import { readGlanceAct, type GlanceView } from '../../../../../src/shared/poe2/windows/glance'
import { SIDE_PANEL } from '../../../../../src/shared/poe2/windows/whole'
import { POE2_WINDOWS_CHANNELS } from '../../../../../src/shared/poe2/windows/windows-state'

const [name, size, program, photos] = process.argv.slice(-4) as [string, string, string, string]
const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms))
const CARD: CopiedItemCard = { ...SEARCHED_CARD, forSale: FOUND, whole: true }
const VIEW: GlanceView = {
  snapshot: null,
  language: 'pt',
  opacity: 100,
  clicksPass: false,
  alwaysPass: false,
  shortcut: 'F8',
  shortcutTaken: false,
  question: { id: '', text: '', state: null, elsewhere: null },
  copied: null,
  lastCopied: null,
  secondChat: false
}
app.setPath('userData', join(photos, `dados-${process.pid}`))

let isRight = true
function say(what: string, isFine: boolean): void {
  console.log(`  ${isFine ? 'certo ' : 'ERRADO'} ${what}`)
  isRight &&= isFine
}

async function openGame() {
  const game = spawn(program, [], { stdio: ['pipe', 'pipe', 'inherit'] })
  const said = createInterface({ input: game.stdout })[Symbol.asyncIterator]()
  const next = async (): Promise<string> => (await said.next()).value
  await next()
  return {
    ask: (order: string): Promise<string> => {
      game.stdin.write(`${order}\n`)
      return next()
    },
    end: () => game.stdin.write('sair\n')
  }
}

type Box = { left: number; top: number; right: number; bottom: number }
type Seen = { inside: Box; item: Box; search: Box; close: Box; lines: string; ads: string }
const READ = `(() => {
  const box = (which) => { const { left, top, right, bottom } = document.querySelector(which).getBoundingClientRect(); return { left, top, right, bottom } }
  const whole = (which) => { const list = document.querySelector(which); const { top, bottom } = list.getBoundingClientRect(); const all = [...list.children].map((one) => one.getBoundingClientRect()); return all.filter((one) => one.top >= top - 1 && one.bottom <= Math.min(bottom, innerHeight) + 1).length + ' de ' + all.length }
  return { inside: { left: 0, top: 0, right: innerWidth, bottom: innerHeight }, item: box('.whole-item'), search: box('.copied-adjust-foot button'), close: box('.whole-item > header > [data-fixed]'), lines: whole('.search-by-lines > section:first-child > ul'), ads: whole('.ads-for-sale > ol') }
})()`
const isIn = (one: Box, other: Box): boolean =>
  one.left >= other.left - 1 &&
  one.top >= other.top - 1 &&
  one.right <= other.right + 1 &&
  one.bottom <= other.bottom + 1

async function prove(): Promise<void> {
  const { workArea, scaleFactor } = screen.getPrimaryDisplay()
  // Com a escala forçada, o Electron divide o tamanho da tela duas vezes: vale o que foi pedido ao Windows.
  const [width, height] = size.split('x').map((side) => Number(side) / scaleFactor) as [
    number,
    number
  ]
  console.log(`${name}: tela ${size} livre ${JSON.stringify(workArea)} escala ${scaleFactor}`)
  // O tamanho do app fica na janela principal: a da busca é de outra partição.
  const main = new BrowserWindow({ show: false })
  await main.loadFile(desktopRendererHtmlPath('glance.html'), { hash: 'whole' }).catch(() => {})
  main.webContents.setZoomFactor(1.3)

  let searches = 0
  const search = wholeSearch({
    view: () => VIEW,
    begins: () => {},
    tellHidden: () => {},
    changed: () => {}
  })
  search.feed({
    card: () => CARD,
    linesOf: async () => linesIn('pt'),
    opened: () => {},
    search: () => (searches += 1)
  })
  ipcMain.handle(POE2_WINDOWS_CHANNELS.look, () => search.view())
  ipcMain.handle(POE2_WINDOWS_CHANNELS.act, (_event, act: unknown) =>
    search.act(readGlanceAct(act))
  )
  const game = await openGame()
  const pixels = (value: number): number => Math.round(value * scaleFactor)
  const overBag = `clicar ${pixels(width * 0.8)} ${pixels(height * 0.65)}`
  await wait(400)

  for (const form of ['whole', 'column'] as const) {
    saveWindows({ whole: { ...savedWindows().whole, opens: form } })
    await game.ask(overBag)
    await search.press()
    const window = BrowserWindow.getAllWindows().find(({ webContents }) =>
      search.isPage(webContents)
    )
    if (!window) {
      say(`${form}: a busca abriu`, false)
      continue
    }
    await wait(1800)
    const seen: Seen = await window.webContents.executeJavaScript(READ)
    const place = window.getContentBounds()
    await game.ask(`foto ${Buffer.from(join(photos, `${name}-${form}.png`)).toString('base64')}`)
    console.log(
      `  ${form}: janela ${JSON.stringify(place)} página ${seen.inside.right} x ${seen.inside.bottom} desenho ${JSON.stringify(seen.item)} linhas ${seen.lines} anúncios ${seen.ads}`
    )
    say(`${form}: o tamanho do app não chega à busca`, window.webContents.getZoomFactor() === 1)
    say(`${form}: o desenho cabe na janela`, isIn(seen.item, seen.inside))
    say(
      `${form}: Buscar inteiro, até ${Math.round(seen.search.bottom)}`,
      isIn(seen.search, seen.inside)
    )
    say(`${form}: fechar inteiro`, isIn(seen.close, seen.inside))
    if (form === 'column') {
      const bag = width - (SIDE_PANEL * height) / 1080
      const gap = bag - (place.x + seen.item.right)
      say(`column: a ${gap.toFixed(1)} do inventário`, gap >= -1 && gap <= 2)
    }
    const press = (x: number, y: number): Promise<string> =>
      game.ask(`clicar ${pixels(place.x + x)} ${pixels(place.y + y)}`)
    const before = searches
    await press((seen.search.left + seen.search.right) / 2, seen.search.bottom - 4)
    say(`${form}: o clique na beirada de baixo de Buscar busca`, searches === before + 1)
    await press((seen.close.left + seen.close.right) / 2, (seen.close.top + seen.close.bottom) / 2)
    await wait(300)
    say(`${form}: o clique no X fecha`, !search.isOpen())
    search.close()
    await wait(300)
  }
  game.end()
}

function end(): void {
  console.log(`RESULTADO ${name}: ${isRight ? 'certo' : 'ERRADO'}`)
  app.exit(isRight ? 0 : 1)
}
setTimeout(() => {
  say('demorou demais', false)
  end()
}, 50_000)
app.on('window-all-closed', () => {})
void app
  .whenReady()
  .then(prove)
  .catch((error: unknown) => {
    console.error(error)
    isRight = false
  })
  .then(end)
