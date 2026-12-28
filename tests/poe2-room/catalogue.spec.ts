// The pieces of the system: reached with the keyboard, named for who listens and readable.
import { expect, test, type Page } from '@playwright/test'

const SHEETS = ['rules', 'press', 'numbers', 'build', 'pieces', 'people', 'whole']

async function open(page: Page, sheet: string): Promise<void> {
  await page.setViewportSize({ width: 1093, height: 614 })
  const id = encodeURIComponent(`poe2/system/catalogue/Catalogue:${sheet}`)
  await page.goto(`/fixtures.html?id=${id}&theme=dark`)
  await expect(page.locator('.cat > main')).not.toBeEmpty()
  await page.evaluate(() => document.fonts.ready)
}

/** Words under 4.5 on what is really behind them: every ground up to the first that is solid. The
 *  lines drawn in the leather are thin and are left out. */
function faint(): string[] {
  // Said only aloud, drawn by the system, inside a mark, or the sample of a shadow over light.
  const UNMEASURED = '.po-said, option, .po-set, [data-corner="words"], [aria-hidden="true"]'
  const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
  const paint = (colours: string[]): number[] => {
    pen.clearRect(0, 0, 1, 1)
    for (const colour of colours) {
      pen.fillStyle = colour
      pen.fillRect(0, 0, 1, 1)
    }
    return [...pen.getImageData(0, 0, 1, 1).data]
  }
  const light = ([red = 0, green = 0, blue = 0]: number[]): number => {
    const part = (value: number): number =>
      value / 255 <= 0.04045 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4
    return 0.2126 * part(red) + 0.7152 * part(green) + 0.0722 * part(blue)
  }
  const found: string[] = []
  const words = document.createTreeWalker(document.querySelector('.cat')!, NodeFilter.SHOW_TEXT)
  while (words.nextNode()) {
    const text = words.currentNode.textContent?.trim() ?? ''
    const own = words.currentNode.parentElement!
    if (!text || own.closest(UNMEASURED)) {
      continue
    }
    const grounds: string[] = []
    for (let at: Element | null = own; at; at = at.parentElement) {
      const { backgroundColor, backgroundImage } = getComputedStyle(at)
      // Of a gradient, its lightest colour is the worst for our light words.
      const colours = [...backgroundImage.matchAll(/rgba?\([^)]+\)|color\([^)]+\)/g)].map(
        ([c]) => c
      )
      colours.sort((one, other) => light(paint([other])) - light(paint([one])))
      grounds.unshift(backgroundColor, ...colours.slice(0, 1))
      if (paint([colours[0] ?? backgroundColor])[3] === 255) {
        break
      }
    }
    const behind = light(paint(grounds))
    const front = light(paint([...grounds, getComputedStyle(own).color]))
    const ratio = (Math.max(behind, front) + 0.05) / (Math.min(behind, front) + 0.05)
    if (ratio < 4.5) {
      found.push(`${ratio.toFixed(1)} ${text.slice(0, 40)}`)
    }
  }
  return found
}

for (const sheet of SHEETS.flatMap((name) => [name, `${name}English`])) {
  test(`${sheet}: named and readable`, async ({ page }) => {
    await open(page, sheet)
    // What is pressed says what it is; the picture alone does not.
    const nameless = await page
      .locator('.cat :is(button, a, input, select, textarea, [role="img"])')
      .evaluateAll((all) =>
        all
          .filter((one) => {
            const labels = 'labels' in one ? [...((one.labels as NodeList | null) ?? [])] : []
            return ![
              one.getAttribute('aria-label'),
              one.textContent,
              one.querySelector('[role="img"]')?.getAttribute('aria-label'),
              document.getElementById(one.getAttribute('aria-labelledby') ?? '')?.textContent,
              ...labels.map((label) => label.textContent)
            ].some((name) => name?.trim())
          })
          .map((one) => one.outerHTML.slice(0, 120))
      )
    expect(nameless).toEqual([])
    expect(await page.evaluate(faint)).toEqual([])
  })
}

test('everything that is pressed is reached with Tab and shows where the keyboard is', async ({
  page
}) => {
  await open(page, 'press')
  const reached = await page.evaluate(
    () =>
      document.querySelectorAll(
        '.cat button:not(:disabled), .cat :is(select, input):not(:disabled)'
      ).length
  )
  const seen = new Set<string>()
  const hidden: string[] = []
  for (let step = 0; step < reached + 5; step++) {
    await page.keyboard.press('Tab')
    const now = await page.evaluate(() => {
      const one = document.activeElement
      if (!one?.closest('.cat')) {
        return null
      }
      const line = (part: Element | null): boolean =>
        part !== null && getComputedStyle(part).outlineStyle === 'solid'
      const shown = line(one) || line(one.closest('.po-choice label, .po-field-box, .po-pick'))
      return {
        at: [...document.querySelectorAll('*')].indexOf(one).toString(),
        shown,
        html: one.outerHTML.slice(0, 90)
      }
    })
    if (now) {
      seen.add(now.at)
      if (!now.shown) {
        hidden.push(now.html)
      }
    }
  }
  expect(hidden).toEqual([])
  // One stop for each choice, whose options go with the arrows; the rest, one by one.
  const stops = await page.evaluate(() => {
    const choices = document.querySelectorAll('.cat [role="radiogroup"]').length
    const radios = document.querySelectorAll('.cat input[type="radio"]').length
    const all = document.querySelectorAll('.cat :is(button, select, input):not(:disabled)').length
    const off = document.querySelectorAll('.cat input[type="radio"]:disabled').length
    return all - (radios - off) + choices
  })
  expect(seen.size).toBe(stops)
})

test('the keyboard chooses, turns on and says the name of a symbol', async ({ page }) => {
  await open(page, 'press')
  const sets = page.getByRole('radiogroup', { name: 'Conjunto', exact: true })
  await sets.getByRole('radio', { name: 'Conjunto 1' }).focus()
  await page.keyboard.press('ArrowRight')
  await expect(sets.getByRole('radio', { name: 'Conjunto 2' })).toBeChecked()

  await open(page, 'people')
  const spoilers = page.getByRole('switch', { name: 'Esconder spoilers' })
  await expect(spoilers).toBeChecked()
  await spoilers.press('Space')
  await expect(spoilers).not.toBeChecked()

  await page.getByRole('button', { name: 'Fechar' }).first().focus()
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Tab')
  await expect(page.getByRole('tooltip').filter({ hasText: 'Fechar' })).toBeAttached()
})
