// Photographs the three ways to say the names of the tree, with the same data, in 1440x900 at
// scale 1: docs/path-of-newbie/visual/telas/nomes. Build and preview the proof pages first.
//   node tests/poe2-room/name-ways.mjs [A] [B] [C]
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { chromium } from '@playwright/test'

const OUT = path.resolve(process.env.OUT ?? 'docs/path-of-newbie/visual/telas/nomes')
const PAGE = `http://127.0.0.1:${process.env.PORT ?? 5198}/fixtures.html?theme=dark&id=poe2/map-room/map-rooms:tree`
const SIZE = { width: 1440, height: 900 }
const [NEAR_AT, STEPS] = [{ x: 560, y: 470 }, 3]
/** Stripped Defences, as the map opens. */
const POINT = { x: 726, y: 364 }

const asked = process.argv.slice(2)
mkdirSync(OUT, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.ORCA_FIXTURES_BROWSER || undefined
})
await Promise.all(
  (asked.length ? asked : ['A', 'B', 'C']).map(async (way) => {
    const context = await browser.newContext({ viewport: SIZE, reducedMotion: 'reduce' })
    const page = await context.newPage()
    page.on('pageerror', (error) => console.log(way, error.message))
    const save = async (name) => {
      await page.waitForTimeout(700)
      const png = (await page.screenshot()).toString('base64')
      const blank = await context.newPage()
      const url = await blank.evaluate(async (source) => {
        const image = new Image()
        image.src = `data:image/png;base64,${source}`
        await image.decode()
        const canvas = document.createElement('canvas')
        canvas.width = image.width
        canvas.height = image.height
        canvas.getContext('2d').drawImage(image, 0, 0)
        return canvas.toDataURL('image/webp', 0.9)
      }, png)
      await blank.close()
      writeFileSync(path.join(OUT, `${way}-${name}.webp`), Buffer.from(url.split(',')[1], 'base64'))
    }
    await page.goto(`${PAGE}&nomes=${way}`)
    await page.waitForFunction(() =>
      ['ready', 'error'].includes(document.documentElement.dataset.fixtureState ?? '')
    )
    await page.evaluate(() => document.fonts.ready)
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(800)
    await save('a-inteira')
    await page.mouse.move(POINT.x, POINT.y, { steps: 4 })
    await save('c-mouse-num-ponto')
    await page.mouse.move(NEAR_AT.x, NEAR_AT.y, { steps: 4 })
    for (let step = 0; step < STEPS; step += 1) {
      await page.mouse.wheel(0, -100)
      await page.waitForTimeout(250)
    }
    // Off the map, so that no hint is over it.
    await page.mouse.move(1250, 640)
    await save('b-perto')
    await context.close()
  })
)
await browser.close()
