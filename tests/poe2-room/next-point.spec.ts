// Whatever opens over the tree, the next point is seen whole, in a low window too.
import { expect, test } from '@playwright/test'

const SIZES = [
  { width: 1093, height: 614 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 }
]
const CASES = ['all', 'allWithItem', 'ahead', 'level', 'help', 'helpOfBuild', 'helpWithItem']

const ALONE = [...CASES, 'where', 'whereEnglish'].map((name) => ({ name, history: false }))
/** The list of conversations is over the conversation, or beside it in a wide window. */
const WITH_HISTORY = ['where', 'help', 'level'].map((name) => ({ name, history: true }))

for (const { name, history } of [...ALONE, ...WITH_HISTORY]) {
  for (const size of SIZES) {
    test(`${name}${history ? ' with the history' : ''} ${size.width}`, async ({ page }) => {
      await page.setViewportSize(size)
      await page.goto(`/fixtures.html?id=poe2/playing/one-notice:${name}&theme=dark`)
      // The page is told its story twice, and the second would close the conversation again.
      await page.waitForFunction(() => document.documentElement.dataset.fixtureState === 'ready')
      await page.locator('.pl-spot.now').waitFor()
      if (name.startsWith('help') || name.startsWith('where')) {
        await page.locator('.pl-opened').waitFor()
      }
      if (history) {
        // The conversation starts closed: the bot opens it.
        await page.locator('.po-bar button[aria-expanded="false"]').first().click()
        await page.locator('.chat-top [data-more]').click()
        await page.locator('.chat-top [data-item="history"]').click()
        await page.locator('.chat-list').waitFor()
      }
      const hidden = (): Promise<string[]> =>
        page.evaluate(() => {
          const point = document.querySelector('.pl-spot.now')!.getBoundingClientRect()
          const map = document.querySelector('.pl-map')!.getBoundingClientRect()
          const over = document.querySelector('.pl-opened, .pl-level')?.getBoundingClientRect()
          const isOut =
            point.left < map.left ||
            point.right > map.right ||
            point.top < map.top ||
            point.bottom > Math.min(map.bottom, window.innerHeight)
          const isUnder =
            over !== undefined &&
            point.left < over.right &&
            point.right > over.left &&
            point.top < over.bottom &&
            point.bottom > over.top
          return [...(isOut ? ['out of the window'] : []), ...(isUnder ? ['covered'] : [])]
        })
      // The boxes fill in and the map gets there on its own: what counts is where it stops.
      await page.waitForTimeout(3500)
      expect(await hidden()).toEqual([])
    })
  }
}

/** The longest words in the names of the tree, and one of the game in Portuguese. */
const LONG_NAMES = [
  'Spaghettification',
  'Projectile Disintegration',
  'Inteligência',
  'Projectile Damage'
]

for (const size of [...SIZES, { width: 700, height: 900 }]) {
  test(`a word of the next point is never broken ${size.width}`, async ({ page }) => {
    await page.setViewportSize(size)
    await page.goto('/fixtures.html?id=poe2/playing/one-notice:ahead&theme=dark')
    await page.locator('.pl-title').waitFor()
    // The time at the level is only in the app: here it is written in, as long as it gets.
    const wrong = await page.evaluate((names) => {
      const gear = document.querySelector('.pl-gear')!
      const title = document.querySelector('.pl-title')!
      if (!document.querySelector('.pl-time')) {
        const time = document.createElement('p')
        time.className = 'pl-time'
        time.innerHTML = '<span>menos de 1 min neste nível ·</span> <span>hoje desde 19:05</span>'
        title.parentElement!.append(time)
      }
      return names.flatMap((name) => {
        title.textContent = name
        const text = title.firstChild!
        const words = name.split(' ').map((word) => {
          const range = document.createRange()
          range.setStart(text, name.indexOf(word))
          range.setEnd(text, name.indexOf(word) + word.length)
          return { word, lines: range.getClientRects().length, box: range.getBoundingClientRect() }
        })
        const beside = gear.getBoundingClientRect()
        return words
          .filter(
            ({ lines, box }) =>
              lines !== 1 ||
              (box.right > beside.left && box.bottom > beside.top && box.top < beside.bottom)
          )
          .map(({ word }) => word)
      })
    }, LONG_NAMES)
    expect(wrong).toEqual([])
  })
}

for (const name of ['whereMissed', 'wherePartly']) {
  for (const size of SIZES) {
    test(`${name} can be asked again ${size.width}`, async ({ page }) => {
      await page.setViewportSize(size)
      await page.goto(`/fixtures.html?id=poe2/playing/look-ahead:${name}&theme=dark`)
      const again = page.locator('.pl-where .action')
      await again.click()
      // It is measured again, and here it fails again.
      await expect(again).toBeInViewport({ ratio: 0.9 })
    })
  }
}
