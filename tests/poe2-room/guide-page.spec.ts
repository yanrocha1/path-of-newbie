// A guide of the AI in one page: the menu stays in sight, goes to each part and lights it, and no
// picture is stretched, whatever the window.
import { expect, test, type Page } from '@playwright/test'

const SIZES = [
  { width: 1093, height: 614 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 }
]
const GUIDES = [
  'campaign',
  'mechanic',
  'mechanicNoPictures',
  'piece',
  'pieceEnglish',
  'cheap',
  'steps',
  'bench'
]

async function open(page: Page, story: string): Promise<void> {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(`/fixtures.html?id=poe2/documents/Documents:${story}&theme=dark`)
  await page.waitForFunction(() => document.documentElement.dataset.fixtureState === 'ready')
  await page.locator('.docs-room .doc').waitFor()
}

for (const size of SIZES) {
  for (const story of GUIDES) {
    test(`${story} at ${size.width}: the menu goes to each part and lights it`, async ({
      page
    }) => {
      await page.setViewportSize(size)
      await open(page, story)
      const stops = page.locator('.doc-menu button')
      const count = await stops.count()
      expect(count).toBeGreaterThan(2)
      for (let at = 0; at < count; at += 1) {
        await stops.nth(at).click()
        await expect(stops.nth(at)).toHaveAttribute('aria-current', 'location')
        await expect(page.locator('.doc-menu [aria-current]')).toHaveCount(1)
        const gap = await page.locator('.docs-room').evaluate((room) => {
          const menu = room.querySelector('.doc-menu')!.getBoundingClientRect()
          const part = document.activeElement!.getBoundingClientRect()
          const left = room.scrollHeight - room.clientHeight - room.scrollTop
          return {
            menu: Math.round(menu.top - room.getBoundingClientRect().top),
            part: left < 2 || Math.abs(part.top - menu.bottom) < 40
          }
        })
        expect(gap).toEqual({ menu: 0, part: true })
      }
    })
  }

  test(`at ${size.width} nothing is wider than the page, nor larger than it is`, async ({
    page
  }) => {
    await page.setViewportSize(size)
    for (const story of GUIDES) {
      await open(page, story)
      const room = page.locator('.docs-room')
      const end = await room.evaluate((element) => element.scrollHeight)
      for (let top = 0; top < end; top += size.height / 2) {
        await room.evaluate((element, to) => element.scrollTo(0, to), top)
        await page.waitForTimeout(20)
      }
      const wrong = await room.evaluate((element) => {
        const edge = element.getBoundingClientRect()
        const wide = [...element.querySelectorAll('.doc :is(p, h1, h2, h3, h4, li, figure, table)')]
          .filter((one) => one.getBoundingClientRect().right > edge.right + 1)
          .map((one) => one.textContent)
        const images = [...element.querySelectorAll<HTMLImageElement>('.doc-figure img')]
        const stretched = images
          .filter(({ width, naturalWidth }) => width > naturalWidth)
          .map(({ alt }) => alt)
        return { wide, stretched }
      })
      expect({ story, ...wrong }).toEqual({ story, wide: [], stretched: [] })
    }
  })
}

test('the menu follows the hand of the person too', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await open(page, 'campaign')
  const lit = page.locator('.doc-menu [aria-current]')
  await expect(lit).toHaveCount(0)
  await page.locator('.doc-menu button').last().click()
  await expect(lit).toHaveText('Quanto demora')
  await page.mouse.move(900, 600)
  await page.mouse.wheel(0, -500)
  await expect(lit).toHaveText('O caminho')
  await page.mouse.wheel(0, -9000)
  await expect(lit).toHaveCount(0)
})

test('a picture that does not exist leaves no place for it', async ({ page }) => {
  await open(page, 'mechanicNoPictures')
  await page.locator('.docs-room').evaluate((room) => room.scrollTo(0, room.scrollHeight))
  await expect(page.locator('.doc-figure, .doc-plate')).toHaveCount(0)
  const columns = await page
    .locator('.doc-piece[data-kind="feature"]')
    .first()
    .evaluate((piece) => getComputedStyle(piece).gridTemplateColumns.split(' ').length)
  expect(columns).toBe(1)
})
