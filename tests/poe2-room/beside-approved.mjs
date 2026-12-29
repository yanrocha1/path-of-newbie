// Puts each screen of the app beside its approved picture, in the three windows, at scale 1:
// docs/path-of-newbie/visual/telas. Build and preview the proof pages first (see VISUAL.md).
//   node tests/poe2-room/beside-approved.mjs [name…]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { chromium } from '@playwright/test'

const DOCS = path.resolve('docs/path-of-newbie/visual')
const PAGES = `http://127.0.0.1:${process.env.PORT ?? 5198}/fixtures.html?theme=dark&id=`
const HERE = 'poe2/screens/approved-screens:'
const SIZES = [
  { width: 1093, height: 614 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 }
]
/** The proof page, here in approved-screens or with its whole name; the approved picture, and the one drawn for the small window when there is one. */
const SCREENS = {
  jogando: { page: 'playing', approved: 'jogando', small: 'jogando-1093' },
  chat: { page: 'playingWithChat', approved: 'chat' },
  'sem-ia': { page: 'playingWithoutAi', approved: 'sem-ia' },
  build: { page: 'build', approved: 'build', small: 'build-1093' },
  'build-objetivo': {
    page: 'buildGoal',
    approved: 'build-objetivo',
    small: 'build-objetivo-1093'
  },
  ajustes: { page: 'settingsGeneral', approved: 'ajustes' },
  'ajustes-fim': { page: 'settingsGeneralEnd', approved: 'ajustes-fim' },
  'primeiro-uso': { page: 'firstUse', approved: 'primeiro-uso' },
  'criar-bot': { page: 'createBot', approved: 'criar-bot' },
  'trazer-build': { page: 'poe2/bring/BringParts:bringBuild', approved: 'trazer-build' },
  cartao: { page: 'poe2/glance/over:approved', approved: 'cartao' },
  leveling: { page: 'leveling', approved: 'leveling' },
  melhorar: { page: 'improve', approved: 'melhorar' }
}
const MOST_BYTES = 250_000

const asked = process.argv.slice(2)
const chosen = Object.entries(SCREENS).filter(([name]) => !asked.length || asked.includes(name))
mkdirSync(path.join(DOCS, 'telas'), { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.ORCA_FIXTURES_BROWSER || undefined
})

/** The approved one on the left and the app on the right, as one WebP that is not too heavy. */
async function join(page, approved, app, size) {
  const url = await page.evaluate(
    async ({ sources, width, height, most }) => {
      const canvas = document.createElement('canvas')
      const gap = 8
      canvas.width = width * 2 + gap
      canvas.height = height
      const pen = canvas.getContext('2d')
      for (const [index, source] of sources.entries()) {
        const image = new Image()
        image.src = source
        await image.decode()
        const scale = Math.min(width / image.width, height / image.height)
        const left = index * (width + gap)
        pen.drawImage(image, left, 0, image.width * scale, image.height * scale)
      }
      for (let quality = 0.86; ; quality -= 0.06) {
        const joined = canvas.toDataURL('image/webp', quality)
        if ((joined.length * 3) / 4 < most || quality < 0.4) {
          return joined
        }
      }
    },
    {
      sources: [
        `data:image/webp;base64,${approved.toString('base64')}`,
        `data:image/png;base64,${app.toString('base64')}`
      ],
      ...size,
      most: MOST_BYTES
    }
  )
  return Buffer.from(url.split(',')[1], 'base64')
}

await Promise.all(
  SIZES.map(async (size) => {
    const context = await browser.newContext({ viewport: size, reducedMotion: 'reduce' })
    const blank = await context.newPage()
    for (const [name, { page: id, approved, small }] of chosen) {
      const page = await context.newPage()
      await page.goto(PAGES + (id.includes(':') ? id : HERE + id))
      await page.waitForFunction(() =>
        ['ready', 'error'].includes(document.documentElement.dataset.fixtureState ?? '')
      )
      await page.evaluate(() => document.fonts.ready)
      await page.waitForLoadState('networkidle')
      // What changes with the piece is measured once the person stops on it.
      await page.waitForTimeout(id.startsWith('build') ? 2600 : 800)
      const picture = size.width < 1200 && small ? small : approved
      const joined = await join(
        blank,
        readFileSync(path.join(DOCS, 'novo', `${picture}.webp`)),
        await page.screenshot(),
        size
      )
      writeFileSync(path.join(DOCS, 'telas', `${name}-${size.width}.webp`), joined)
      await page.close()
    }
    await context.close()
  })
)
await browser.close()
