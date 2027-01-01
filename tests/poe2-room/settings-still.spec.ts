// Nothing pressed or reached with Tab pushes the settings window up: only the open page scrolls.
import { expect, test, type Page } from '@playwright/test'

const SIZES = [
  { width: 1093, height: 614 },
  { width: 1440, height: 900 }
]
const PAGES = 14
const MOST_TABS = 80

/** What moved, or is taller than itself, among all that holds the open page. */
const pushed = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const scroller = document.querySelector('.settings-body .po-window > div:last-child > div')!
    const found: string[] = []
    for (let one = scroller.parentElement; one; one = one.parentElement) {
      if (one.scrollTop !== 0) {
        found.push(`${one.className || one.tagName} moved ${one.scrollTop}`)
      }
      if (one.closest('.settings-window') && one.scrollHeight > one.clientHeight + 1) {
        found.push(`${one.className || one.tagName} ${one.scrollHeight} > ${one.clientHeight}`)
      }
    }
    return found
  })

async function open(page: Page, id: string, size: (typeof SIZES)[number]): Promise<void> {
  await page.setViewportSize(size)
  await page.goto(`/fixtures.html?id=${encodeURIComponent(id)}&theme=dark`)
  await page.waitForFunction(() => document.documentElement.dataset.fixtureState === 'ready')
  await page.locator('dialog.settings-window').waitFor()
}

/** With Tab through the whole window, until it comes back to where it began. */
async function walk(page: Page): Promise<number> {
  await page.locator('dialog.settings-window').focus()
  let inPage = 0
  for (let at = 0; at < MOST_TABS; at += 1) {
    await page.keyboard.press('Tab')
    const now = await page.evaluate(() => {
      const one = document.activeElement!
      const isAgain = one.hasAttribute('data-walked')
      one.setAttribute('data-walked', '')
      return { isAgain, isInPage: Boolean(one.closest('.po-window > div:last-child > div')) }
    })
    if (now.isAgain) {
      break
    }
    inPage += now.isInPage ? 1 : 0
    expect(await pushed(page), `Tab ${at + 1}`).toEqual([])
  }
  return inPage
}

for (const size of SIZES) {
  for (let nth = 0; nth < PAGES; nth += 1) {
    test(`page ${nth + 1} stays in its place ${size.width}`, async ({ page }) => {
      await open(page, 'poe2/screens/approved-screens:settingsGeneral', size)
      const menu = page.locator(".settings-menu [role='group'] > button")
      await expect(menu).toHaveCount(PAGES)
      await menu.nth(nth).click()
      await expect(menu.nth(nth)).toHaveAttribute('aria-current')
      await page.waitForTimeout(300)
      expect(await pushed(page)).toEqual([])
      await walk(page)
      // Every choice hidden under what is pressed, last one first, or a text field. A drawing takes no
      // press: what is over it does.
      const hidden = page.locator(
        ".settings-body .po-window > div:last-child > div :is(label:has(input:is([type='radio'], [type='checkbox'])), .po-field input, textarea):not([inert] *)"
      )
      for (let at = (await hidden.count()) - 1; at >= 0; at -= 1) {
        const one = hidden.nth(at)
        if ((await one.isVisible()) && (await one.isEnabled())) {
          await one.click()
          // A question over the window is answered with no.
          if ((await page.locator('dialog[open]').count()) > 1) {
            await page.keyboard.press('Escape')
          }
          expect(await pushed(page), `press ${at + 1}`).toEqual([])
        }
      }
    })
  }

  test(`the key of the person: its company is read, and choosing another moves nothing ${size.width}`, async ({
    page
  }) => {
    await open(page, 'poe2/api-keys/ApiKeys:settings', size)
    expect(await pushed(page)).toEqual([])
    const companies = page.locator('.key-whose label')
    for (const name of ['OpenRouter', 'Google AI Studio', 'DeepSeek']) {
      const card = companies.filter({ hasText: name })
      await card.click()
      await expect(card.locator('input')).toBeChecked()
      expect(await pushed(page), name).toEqual([])
      const [words, ground] = await card.evaluate((one) => [
        getComputedStyle(one.querySelector('b')!).color,
        getComputedStyle(one).backgroundColor
      ])
      expect(words, name).not.toBe(ground)
    }
    expect(await walk(page)).toBeGreaterThan(3)
  })
}
