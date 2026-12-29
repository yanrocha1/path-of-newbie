// The Playing tab at its fullest: the answer of an item is read without scrolling, and a small laptop
// still sees the tree under what the tab has to tell.
import { expect, test, type Page } from '@playwright/test'

const DESKTOPS = [
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 }
]
const LAPTOP = { width: 1093, height: 614 }

async function open(page: Page, id: string, size: { width: number; height: number }) {
  await page.setViewportSize(size)
  await page.goto(`/fixtures.html?id=poe2/playing/${id}&theme=dark`)
  await page.waitForFunction(() => document.documentElement.dataset.fixtureState === 'ready')
  await page.locator('.pl-spot.now').waitFor()
}

for (const name of [
  'item',
  'itemEnglish',
  'itemLooking',
  'itemMedium',
  'itemMediumEnglish',
  'itemAndNotice',
  'itemMost',
  'itemMostEnglish',
  'itemMostAndNotice',
  'itemOther',
  'itemOtherEnglish',
  'itemOtherMost',
  'itemOtherMostEnglish',
  'itemToSell'
]) {
  for (const size of DESKTOPS) {
    test(`${name}: verdict, value, numbers and buttons with nothing to scroll ${size.width}`, async ({
      page
    }) => {
      await open(page, `close-quarters:${name}`, size)
      const found = page.locator('.pl-copied .copied-found')
      await expect(found.locator('h3')).toBeVisible()
      await expect(found.locator('.value-line')).toBeVisible()
      expect(await found.locator('li').count()).toBeGreaterThan(1)
      const hidden = await page.evaluate(() =>
        ['.pl-room', '.pl-copied .copied-found'].map((where) => {
          const box = document.querySelector(where)!
          return box.scrollHeight - box.clientHeight
        })
      )
      expect(hidden).toEqual([0, 0])
      for (const words of [
        'Ver no navegador',
        'See in browser',
        'Estou usando',
        'I’m wearing it'
      ]) {
        for (const button of await page
          .locator('.pl-copied footer button', { hasText: words })
          .all()) {
          await expect(button).toBeInViewport({ ratio: 1 })
        }
      }
    })
  }
}

for (const name of ['notice', 'noticeEnglish']) {
  test(`${name}: what is told leaves the tree its place on a small laptop`, async ({ page }) => {
    await open(page, `close-quarters:${name}`, LAPTOP)
    const seen = await page.evaluate(() => {
      const box = (where: string) => document.querySelector(where)!.getBoundingClientRect()
      const left = document.querySelector('.pl-way b')!
      left.textContent = 'Faltam 29'
      const words = document.createRange()
      words.selectNodeContents(left)
      const art = box('.class-art')
      return {
        // The tree goes on under the top of the window, but nothing is read there.
        top: box('.pl-tells').bottom - box('.shell-top').bottom,
        room: box('.pl-room').bottom - box('.shell-top').bottom,
        words: words.getBoundingClientRect().right,
        // The left half of every painting is dark (art/ClassArt.tsx).
        face: art.left + art.width / 2
      }
    })
    expect(seen.top / seen.room).toBeLessThan(0.4)
    expect(seen.words).toBeLessThan(seen.face)
  })
}

for (const name of ['one-notice:where', 'one-notice:whereEnglish', 'look-ahead:where']) {
  test(`${name}: every way to get it is seen at once on a small laptop`, async ({ page }) => {
    await open(page, name, LAPTOP)
    const box = page.locator('.pl-where')
    await expect(box.locator('li')).not.toHaveCount(0)
    expect(await box.evaluate((one) => one.scrollHeight - one.clientHeight)).toBeLessThanOrEqual(0)
    await expect(box.locator('li').last()).toBeInViewport({ ratio: 1 })
  })
}

test('all of the answer opens whole on a small laptop, with the tab scrolled to it', async ({
  page
}) => {
  await open(page, 'close-quarters:itemMost', LAPTOP)
  await page.locator('.copied-all').click()
  const all = page.locator('.pl-over > .copied-item')
  await expect(all).toBeInViewport({ ratio: 1 })
  await expect(all.getByRole('button', { name: 'Estou usando' })).toBeInViewport({ ratio: 1 })
  // Nothing lies over it: a press on its first line is a press on it.
  expect(
    await all.evaluate((item) => {
      const { left, top, width } = item.getBoundingClientRect()
      return item.contains(document.elementFromPoint(left + width / 2, top + 24))
    })
  ).toBe(true)
  await page.keyboard.press('Escape')
  await expect(all).toHaveCount(0)
})

for (const size of [LAPTOP, ...DESKTOPS]) {
  test(`which other build wants it is read whole, near the verdict ${size.width}`, async ({
    page
  }) => {
    for (const [name, words, lead] of [
      ['itemOther', 'Guarde para a sua Lich: +82% de dano', 'Outras builds procuram isto:'],
      ['itemOtherEnglish', 'Keep it for your Lich: +82% damage', 'Other builds look for this:']
    ] as const) {
      await open(page, `close-quarters:${name}`, size)
      const card = page.locator('.pl-copied .copied-brief')
      await expect(card.locator('.copied-answer').getByText(words)).toBeInViewport({ ratio: 1 })
      // What is announced comes right after the colon.
      const announced = card.getByText(lead, { exact: true })
      await expect(announced).toBeInViewport({ ratio: 1 })
      expect(
        await announced.evaluate((said) => said.nextElementSibling?.querySelector('li') !== null)
      ).toBe(true)
    }
  })

  test(`the value is read whole, broken only between its parts ${size.width}`, async ({ page }) => {
    for (const name of ['itemMedium', 'itemMediumEnglish', 'itemMost', 'itemMostEnglish']) {
      await open(page, `close-quarters:${name}`, size)
      const line = page.locator('.copied-brief .value-line')
      await expect(line).toContainText(/confiança|confidence/)
      const cut = await line.evaluate((one) => {
        const { right, bottom } = one.getBoundingClientRect()
        return [...one.children]
          .filter((part) => {
            const box = part.getBoundingClientRect()
            return (
              part.getClientRects().length !== 1 ||
              box.right > right + 0.5 ||
              box.bottom > bottom + 0.5
            )
          })
          .map((part) => part.textContent)
      })
      expect(cut, name).toEqual([])
    }
  })

  test(`whose place it takes is never cut ${size.width}`, async ({ page }) => {
    for (const name of ['item', 'itemEnglish', 'itemMost', 'itemMostEnglish', 'itemOtherMost']) {
      await open(page, `close-quarters:${name}`, size)
      const cut = await page
        .locator('.copied-brief .copied-answer > p')
        .evaluateAll((all) =>
          all
            .filter((p) => p.scrollHeight > p.clientHeight || p.scrollWidth > p.clientWidth)
            .map((p) => p.textContent)
        )
      expect(cut, name).toEqual([])
      await expect(page.locator('.copied-brief .copied-answer')).toContainText(
        'Whispering Halo of Winter.'
      )
    }
  })
}
