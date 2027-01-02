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
        const images = [...element.querySelectorAll<HTMLImageElement>('.doc img')]
        const stretched = images
          .filter((one) => {
            const { width, height } = one.getBoundingClientRect()
            return width > one.naturalWidth + 0.5 || height > one.naturalHeight + 0.5
          })
          .map((one) => `${one.closest('section')?.dataset.kind} ${one.alt}`)
        // The plate lies close around a small picture.
        const empty = [...element.querySelectorAll('.doc-opening, [data-kind="feature"]')]
          .flatMap((one) => [...one.querySelectorAll('[data-from="name"] .doc-plate')])
          .filter((plate) => {
            const image = plate.querySelector('img')!.getBoundingClientRect()
            const { width, height } = plate.getBoundingClientRect()
            return width > image.width + 200 || height > image.height + 200
          }).length
        return { wide, stretched, empty }
      })
      expect({ story, ...wrong }).toEqual({ story, wide: [], stretched: [], empty: 0 })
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

test('a picture that came broken goes away with its place', async ({ page }) => {
  await open(page, 'campaign')
  const feature = page.locator('.doc-piece[data-kind="feature"]').first()
  await expect(feature.locator('.doc-plate img')).toHaveCount(1)
  await feature.locator('.doc-plate img').evaluate((image: HTMLImageElement) => {
    image.src = 'data:image/png;base64,AAAA'
  })
  await expect(feature.locator('.doc-figure')).toHaveCount(0)
  const { words, whole } = await feature.evaluate((piece) => ({
    words: piece.querySelector('.doc-words')!.getBoundingClientRect().left,
    whole: piece.getBoundingClientRect().left
  }))
  expect(words).toBe(whole)
})

for (const size of SIZES) {
  test(`at ${size.width} the line of time goes from side to side`, async ({ page }) => {
    await page.setViewportSize(size)
    await open(page, 'campaign')
    const at = await page.locator('[data-kind="timeline"] > ol').evaluate((list) => {
      const edge = list.getBoundingClientRect()
      const stops = [...list.children].map((one) => one.getBoundingClientRect())
      return {
        rows: new Set(stops.map(({ top }) => Math.round(top))).size,
        last: (stops.at(-1)!.left - edge.left) / edge.width,
        end: Math.round(stops.at(-1)!.right - edge.right)
      }
    })
    expect(at.rows).toBe(1)
    expect(at.last).toBeGreaterThan(0.6)
    expect(at.end).toBe(0)
  })
}

test('the ring on Back is only for who walks by the keyboard', async ({ page }) => {
  const back = page.locator('.docs-back')
  const isRinged = (): Promise<boolean> =>
    back.evaluate((button) => button.matches(':focus-visible'))
  await open(page, 'campaign')
  expect(await isRinged()).toBe(false)
  await back.click()
  const first = page.locator('.docs-open').first()
  await first.click()
  await back.waitFor()
  expect(await isRinged()).toBe(false)
  // Tab still goes on from there.
  await page.keyboard.press('Tab')
  expect(await isRinged()).toBe(true)
  await page.keyboard.press('Enter')
  await first.focus()
  await page.keyboard.press('Enter')
  await back.waitFor()
  expect(await isRinged()).toBe(true)
})
