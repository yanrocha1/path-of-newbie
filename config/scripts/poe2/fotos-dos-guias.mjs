// As fotos dos guias com as imagens de verdade: node config/scripts/poe2/fotos-dos-guias.mjs
// Busca cada imagem pelo mesmo caminho do app (site do jogo e PoE2 Wiki), fotografa a página inteira em
// 1440 e 1920 e diz o que não veio. Não abre janela. Tudo fica em .cache/fixtures/fotos-dos-guias.
// "--sem-rede" usa só as imagens que já estão no repositório.
import { spawnSync } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
import { build, preview } from 'vite'

const root = resolve(import.meta.dirname, '../../..')
process.chdir(root)
const work = join(root, '.cache/fixtures/fotos-dos-guias')
const out = join(work, 'fotos')
const CONFIG = 'tests/poe2-room/vite.config.mts'
const PORT = 5197
const isOffline = process.argv.includes('--sem-rede')
const SIZES = [
  [1440, 900],
  [1920, 1080]
]
const PHOTOS = {
  campaign: 'guias/campanha',
  campaignSpoilers: 'guias/campanha-com-spoilers',
  mechanic: 'guias/mecanica',
  mechanicSpoilers: 'guias/mecanica-com-spoilers',
  mechanicNoPictures: 'guias/mecanica-sem-imagens',
  piece: 'guias/peca',
  pieceEnglish: 'guias/peca-ingles',
  cheap: 'guias/ia-barata',
  signs: 'guias/ia-barata-com-erros',
  oldWords: 'guia-antigo/depois/imagem-que-e-texto',
  steps: 'guia-antigo/depois/campanha',
  bench: 'guia-antigo/depois/pecas'
}

async function picturesOfTheApp() {
  const outDir = join(work, 'codigo')
  await build({
    configFile: false,
    logLevel: 'error',
    publicDir: false,
    build: {
      ssr: 'src/main/poe2/game-pictures/game-pictures.ts',
      outDir,
      emptyOutDir: true,
      rolldownOptions: { output: { entryFileNames: 'game-pictures.mjs' } }
    }
  })
  const { gamePictures } = await import(pathToFileURL(join(outDir, 'game-pictures.mjs')).href)
  return gamePictures(join(work, 'imagens'), fetch)
}

/** Opens as tall as the whole page, so that every picture of it is seen and asked for. */
async function photograph(browser, story, name, [width, height], answer) {
  const context = await browser.newContext({
    viewport: { width, height },
    reducedMotion: 'reduce'
  })
  const page = await context.newPage()
  let waiting = 0
  await page.exposeFunction('poe2RealPicture', async (key) => {
    waiting += 1
    try {
      return await answer(key)
    } finally {
      waiting -= 1
    }
  })
  await page.goto(
    `http://127.0.0.1:${PORT}/fixtures.html?theme=dark&id=poe2/documents/Documents:${story}`
  )
  await page.waitForFunction(() => document.documentElement.dataset.fixtureState === 'ready')
  for (let quiet = 0; quiet < 3;) {
    const more = await page.evaluate(() => {
      const room = document.querySelector('.docs-room')
      return room.scrollHeight - room.clientHeight
    })
    if (more > 1) {
      const now = page.viewportSize()
      await page.setViewportSize({ width, height: now.height + more })
    }
    quiet = more > 1 || waiting > 0 ? 0 : quiet + 1
    await page.waitForTimeout(250)
  }
  await page.screenshot({ path: join(out, `${name}-${width}.png`) })
  await context.close()
}

mkdirSync(work, { recursive: true })
rmSync(out, { recursive: true, force: true })
const made = spawnSync(
  process.execPath,
  ['node_modules/vite/bin/vite.js', 'build', '--config', CONFIG],
  { stdio: 'inherit', windowsHide: true }
)
if (made.status !== 0) {
  process.exit(made.status ?? 1)
}
const app = isOffline ? null : await picturesOfTheApp()
const answers = new Map()
const answer = (key) => {
  if (!answers.has(key)) {
    answers.set(key, app ? app.get(key) : Promise.resolve(null))
  }
  return answers.get(key)
}
const server = await preview({ configFile: CONFIG, preview: { port: PORT } })
const own = process.env.ORCA_FIXTURES_BROWSER
const browser = await chromium.launch(
  own ? { executablePath: own } : process.platform === 'win32' ? { channel: 'msedge' } : {}
)
try {
  for (const [story, name] of Object.entries(PHOTOS)) {
    await Promise.all(SIZES.map((size) => photograph(browser, story, name, size, answer)))
    console.log(name)
  }
} finally {
  await browser.close()
  await server.close()
}
const missing = []
for (const [key, came] of answers) {
  if (!(await came)) {
    missing.push(key)
  }
}
const said = [
  `Vieram ${answers.size - missing.length} de ${answers.size} imagens da internet.`,
  ...missing.toSorted().map((key) => `Não veio: ${key}`)
].join('\n')
writeFileSync(join(out, 'o-que-veio.txt'), `${said}\n`)
console.log(`${said}\nFotos em ${out}`)
