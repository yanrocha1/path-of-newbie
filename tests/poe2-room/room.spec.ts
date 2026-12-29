// Every proof page keeps the distances of docs/path-of-newbie/VISUAL.md ("Respiro").
import { globSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { expect, test as base, type BrowserContext, type Page } from '@playwright/test'
import { KEPT_TOGETHER, MARKS } from './kept-together'
import { measureRoom, type RoomRules } from './measure-room'

const RENDERER = path.resolve('src/renderer/src')
const SIZES = [
  { width: 1093, height: 614 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 }
]
const RULES: RoomRules = {
  together: KEPT_TOGETHER.map(({ where }) => where),
  marks: MARKS.map(({ where }) => where),
  control: 6.5,
  edge: 6.5,
  block: 12
}
/** Where every distance found goes, to compare one state of the app with another. */
const REPORT = process.env.POE2_ROOM_REPORT

const pages = globSync('poe2/**/*.fixture.tsx', { cwd: RENDERER }).flatMap((file) => {
  const names = readFileSync(path.join(RENDERER, file), 'utf8').matchAll(/^export const (\w+)/gm)
  return [...names].map(
    ([, name]) => `${file.replaceAll('\\', '/').replace('.fixture.tsx', '')}:${name}`
  )
})

/** One context for all pages of a worker, so the app is downloaded and read once. */
const test = base.extend<object, { shared: BrowserContext }>({
  shared: [
    async ({ browser }, share) => {
      const context = await browser.newContext({ reducedMotion: 'reduce' })
      await share(context)
      await context.close()
    },
    { scope: 'worker' }
  ],
  page: async ({ shared }, share) => {
    const page = await shared.newPage()
    await share(page)
    await page.close()
  }
})

/** Some pages read the tree or a build after they open: an empty screen would keep every distance. */
async function untilFilled(page: Page): Promise<void> {
  await page.waitForFunction(
    () => {
      // Around the screen itself, the tabs and a hidden button are there from the start.
      const screen =
        document.querySelector<HTMLElement>('.poe2 .bring-screen') ??
        document.querySelector<HTMLElement>('.poe2 main > .content') ??
        document.querySelector<HTMLElement>('.poe2 main')
      return screen
        ? screen.innerText.trim() !== '' ||
            document.querySelector('.poe2 main > .web-pane:not(.away)') !== null
        : !document.querySelector('.poe2 .tab-band')
    },
    undefined,
    { timeout: 60_000 }
  )
}

async function untilStill(page: Page): Promise<void> {
  await page.waitForLoadState('networkidle')
  let [last, since] = ['', Date.now()]
  const start = Date.now()
  while (Date.now() - since < 500 && Date.now() - start < 20_000) {
    const now = await page.evaluate(() =>
      [
        document.querySelectorAll('*').length,
        document.body.innerText.length,
        performance.getEntriesByType('resource').length
      ].join()
    )
    if (now !== last) {
      ;[last, since] = [now, Date.now()]
    }
    await page.waitForTimeout(100)
  }
}

for (const id of pages) {
  test(id, async ({ page, baseURL }) => {
    await page.setViewportSize(SIZES[0]!)
    await page.goto(`${baseURL}/fixtures.html?id=${encodeURIComponent(id)}&theme=dark`)
    await page.waitForFunction(
      () => ['ready', 'error'].includes(document.documentElement.dataset.fixtureState ?? ''),
      undefined,
      { timeout: 60_000 }
    )
    expect(await page.evaluate(() => document.documentElement.dataset.fixtureError)).toBeUndefined()
    await page.evaluate(() => document.fonts.ready)
    await untilFilled(page)
    await untilStill(page)
    // On a busy computer the screen itself may only be there by now.
    await untilFilled(page)
    await untilStill(page)
    const close = []
    for (const size of SIZES) {
      await page.setViewportSize(size)
      await page.waitForTimeout(200)
      const found = await page.evaluate(measureRoom, RULES)
      close.push(...found.map((thing) => ({ size: `${size.width}x${size.height}`, ...thing })))
      if (process.env.POE2_ROOM_PHOTOS) {
        const name = `${id.replace(/[/:]/g, '_')}-${size.width}.png`
        await page.screenshot({ path: path.join(process.env.POE2_ROOM_PHOTOS, name) })
      }
    }
    if (REPORT) {
      mkdirSync(REPORT, { recursive: true })
      const file = path.join(REPORT, `${id.replace(/[/:]/g, '_')}.json`)
      writeFileSync(file, JSON.stringify(close, null, 1))
      return
    }
    expect(close.map((thing) => Object.values(thing).join('  '))).toEqual([])
  })
}
