// The card of the copied item, opened in the conversation: its name is read, its buttons are whole,
// and only what is between them scrolls. Measured in a real window.
import { expect, test, type Page } from '@playwright/test'

const SIZES = [
  { width: 1093, height: 614 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 }
]
const EMPTY = [
  'ring',
  'adjusted',
  'adjustedLarge',
  'adjustedEnglish',
  'lines',
  'linesLarge',
  'defence',
  'defenceEnglish',
  'noValue',
  'sell'
].map((name) => `poe2/copied-item/card-in-chat:${name}`)
const FITS = ['ring', 'adjusted', 'adjustedLarge', 'adjustedEnglish', 'noValue', 'sell']
const TALKING = ['itemOne', 'itemMany', 'itemManyEnglish', 'bothMany'].map(
  (name) => `poe2/chat/RoomToRead:${name}`
)

async function open(page: Page, id: string): Promise<void> {
  await page.setViewportSize(SIZES[0]!)
  await page.goto(`/fixtures.html?id=${encodeURIComponent(id)}&theme=dark`)
  await page.waitForFunction(
    () => ['ready', 'error'].includes(document.documentElement.dataset.fixtureState ?? ''),
    undefined,
    { timeout: 60_000 }
  )
  expect(await page.evaluate(() => document.documentElement.dataset.fixtureError)).toBeUndefined()
  await page.evaluate(() => document.fonts.ready)
  const box = page.locator('.chat-column > .app-notices')
  if ((await box.getAttribute('data-fold')) !== 'open') {
    await page.waitForTimeout(600)
    await page.locator('.folded .copied-row').click()
  }
  await expect(box).toHaveAttribute('data-fold', 'open')
}

const measure = (page: Page) =>
  page.evaluate(() => {
    const slot = document.querySelector<HTMLElement>('.app-notices > [data-notice]:not([hidden])')!
    const card = slot.querySelector('.copied-item')!
    const name = card.querySelector<HTMLElement>('.copied-name b')!
    const found = card.querySelector<HTMLElement>('.copied-found')!
    const end = Math.min(
      slot.getBoundingClientRect().bottom,
      document.querySelector('.fold-notice')!.getBoundingClientRect().top
    )
    slot.blur()
    slot.focus()
    return {
      nameWidth: name.clientWidth,
      nameLines: Math.round(
        name.clientHeight / Number.parseFloat(getComputedStyle(name).lineHeight)
      ),
      isNameCut: name.scrollHeight > name.clientHeight + 1 || name.scrollWidth > name.clientWidth,
      cardScrolls: slot.scrollHeight - slot.clientHeight,
      wholeButtons: [...card.querySelectorAll(':is(footer, .copied-adjust-foot) button')].every(
        (one) => one.getBoundingClientRect().bottom <= end && one.scrollWidth <= one.clientWidth
      ),
      read: found.clientHeight,
      hidden: found.scrollHeight - found.clientHeight,
      foot: [...card.querySelectorAll(':is(footer, .copied-adjust-foot) button')]
        .filter((one) => one.checkVisibility())
        .map((one) => one.textContent),
      outline: slot.matches(':focus-visible') ? getComputedStyle(slot).outlineStyle : 'not marked'
    }
  })

for (const id of [...EMPTY, ...TALKING]) {
  test(`${id}: the name and the buttons are whole`, async ({ page }) => {
    await open(page, id)
    for (const size of SIZES) {
      await page.setViewportSize(size)
      await page.waitForTimeout(400)
      await page.keyboard.press('Shift')
      const seen = await measure(page)
      const at = `${size.width}: ${JSON.stringify(seen)}`
      expect.soft(seen.nameWidth, at).toBeGreaterThan(80)
      // A name is only cut once it has its two lines.
      expect.soft(!seen.isNameCut || seen.nameLines === 2, at).toBe(true)
      expect.soft(seen.cardScrolls, at).toBe(0)
      expect.soft(seen.wholeButtons, at).toBe(true)
      expect.soft(seen.read, at).toBeGreaterThan(120)
      expect.soft(seen.outline, at).toBe('none')
      // What gets better or worse is seen at once, in the usual window.
      if (size.width >= 1440 && FITS.some((name) => id.endsWith(`:${name}`))) {
        expect.soft(seen.hidden, at).toBe(0)
      }
      if (id.includes(':lines')) {
        expect.soft(seen.foot, at).toEqual(['Buscar de novo'])
      }
      await page
        .locator('.app-notices [data-notice]:not([hidden]) :is(footer, .copied-adjust-foot) button')
        .filter({ visible: true })
        .last()
        .focus()
      const inside = await page.evaluate(
        () => getComputedStyle(document.activeElement!).outlineStyle
      )
      expect.soft(inside, `${size.width}: the button keeps its mark`).toBe('solid')
    }
  })
}
