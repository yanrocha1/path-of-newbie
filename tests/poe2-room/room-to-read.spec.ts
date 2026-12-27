// The conversation comes first in its column: what the app says above the field stays small, and
// there is always room to read. Measured in a real window, on the proof pages of the conversation.
import path from 'node:path'
import { expect, test, type Page } from '@playwright/test'

const SIZES = [
  { width: 1093, height: 614 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 }
]
/** Four lines of a message at the size the app comes with. */
const LEGIBLE = 120
/** "About a third", for what is stacked on a conversation not yet begun. */
const SHARE = 0.36
/** One line and how many more wait, with messages on the screen. */
const LINE = 96

type Room = {
  /** Between the top line of the conversation and the field. */
  free: number
  stacked: number
  messages: number
}

async function open(page: Page, name: string): Promise<void> {
  await page.goto(
    `/fixtures.html?id=${encodeURIComponent(`poe2/chat/RoomToRead:${name}`)}&theme=dark`
  )
  await page.waitForFunction(
    () => ['ready', 'error'].includes(document.documentElement.dataset.fixtureState ?? ''),
    undefined,
    { timeout: 60_000 }
  )
  expect(await page.evaluate(() => document.documentElement.dataset.fixtureError)).toBeUndefined()
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(600)
}

const measure = (page: Page): Promise<Room> =>
  page.evaluate(() => {
    const column = document.querySelector('.chat-column')!
    const box = (selector: string): DOMRect => {
      const found = [...column.querySelectorAll(selector)].at(-1)
      if (!found) {
        throw new Error(`Not on the page: ${selector}`)
      }
      return found.getBoundingClientRect()
    }
    const top = box('.chat-top').bottom
    const field = box('.poe2-compose').top
    const stage = box('.chat-stage').top
    return {
      free: Math.round(field - top),
      stacked: Math.round(stage - top),
      messages: Math.round(field - stage)
    }
  })

/** What is cut: the answer of the item, or a question to begin with. */
const cut = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    /** Where what scrolls ends: below it nothing of the question is seen. */
    const end = (one: Element): number => {
      const box = one.parentElement
      if (!box) {
        return innerHeight
      }
      return getComputedStyle(box).overflowY === 'visible'
        ? end(box)
        : box.getBoundingClientRect().bottom
    }
    const seen = (one: Element): boolean => one.checkVisibility({ visibilityProperty: true })
    const said = [...document.querySelectorAll('.folded .copied-said')].filter(
      (one) =>
        seen(one) && (one.scrollWidth > one.clientWidth || one.scrollHeight > one.clientHeight)
    )
    const asked = [...document.querySelectorAll('.starters > *')].filter(
      (one) => seen(one) && one.getBoundingClientRect().bottom > end(one) + 0.5
    )
    return [...said, ...asked].map((one) => one.textContent ?? '')
  })

async function photo(page: Page, name: string, width: number): Promise<void> {
  if (process.env.POE2_ROOM_PHOTOS) {
    await page.screenshot({ path: path.join(process.env.POE2_ROOM_PHOTOS, `${name}-${width}.png`) })
  }
}

for (const name of ['itemBefore', 'itemBeforeEnglish', 'noticeBefore', 'bothBefore']) {
  test(`${name}: at most about a third of the conversation`, async ({ page }) => {
    await page.setViewportSize(SIZES[0]!)
    await open(page, name)
    for (const size of SIZES) {
      await page.setViewportSize(size)
      await page.waitForTimeout(400)
      const room = await measure(page)
      await photo(page, name, size.width)
      console.log(name, size.width, JSON.stringify(room))
      expect.soft(room.stacked, `${size.width}: ${JSON.stringify(room)}`).toBeGreaterThan(30)
      expect
        .soft(room.stacked / room.free, `${size.width}: ${JSON.stringify(room)}`)
        .toBeLessThanOrEqual(SHARE)
      expect.soft(await cut(page), `cut at ${size.width}`).toEqual([])
    }
  })
}

for (const name of [
  'itemOne',
  'itemOneEnglish',
  'itemMany',
  'itemManyEnglish',
  'noticeOne',
  'noticeMany',
  'noticeManyEnglish',
  'bothMany',
  'bothManyEnglish'
]) {
  test(`${name}: one line, and the messages can be read`, async ({ page }) => {
    await page.setViewportSize(SIZES[0]!)
    await open(page, name)
    for (const size of SIZES) {
      await page.setViewportSize(size)
      await page.waitForTimeout(400)
      const room = await measure(page)
      await photo(page, name, size.width)
      console.log(name, size.width, JSON.stringify(room))
      expect.soft(room.stacked, `${size.width}: ${JSON.stringify(room)}`).toBeGreaterThan(30)
      expect.soft(room.stacked, `${size.width}: ${JSON.stringify(room)}`).toBeLessThanOrEqual(LINE)
      expect
        .soft(room.messages, `${size.width}: ${JSON.stringify(room)}`)
        .toBeGreaterThanOrEqual(LEGIBLE)
    }
  })
}

for (const name of ['itemMany', 'bothMany', 'noticeMany']) {
  test(`${name}: a press shows the rest over the messages, and none of them moves`, async ({
    page
  }) => {
    await page.setViewportSize(SIZES[0]!)
    await open(page, name)
    for (const size of SIZES) {
      await page.setViewportSize(size)
      await page.waitForTimeout(400)
      const before = await measure(page)
      const box = page.locator('.chat-column > .app-notices')
      await page.locator('.folded button').first().click()
      await expect(box).toHaveAttribute('data-fold', 'open')
      await page.waitForTimeout(400)
      await photo(page, `${name}-open`, size.width)
      expect(await measure(page)).toEqual(before)
      // All of it is over the messages, and the field stays free.
      const [opened, field] = [await box.boundingBox(), page.locator('.poe2-compose').last()]
      expect(opened!.height).toBeGreaterThan(LEGIBLE)
      expect(opened!.y + opened!.height).toBeLessThanOrEqual((await field.boundingBox())!.y + 1)
      // Writing the next question gives the messages back; so does Esc.
      await (size.width === 1440
        ? page.keyboard.press('Escape')
        : field.locator('textarea').click())
      await expect(box).toHaveAttribute('data-fold', 'closed')
      expect(await measure(page)).toEqual(before)
    }
  })
}
