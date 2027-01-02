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
  await expect(page.getByText('Muita gente, pouco espaço')).toBeVisible()
  await expect(page.locator('.doc-figure[data-from="wiki"]')).toHaveCount(0)
  const columns = await page
    .locator('.doc-piece[data-kind="feature"]')
    .last()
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

/** The largest jump of light between one column of the picture and the next. */
async function sharpestEdge(page: Page, shot: Buffer): Promise<number> {
  return page.evaluate(async (data) => {
    const image = new Image()
    image.src = `data:image/png;base64,${data}`
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = image.width
    canvas.height = image.height
    const brush = canvas.getContext('2d')!
    brush.drawImage(image, 0, 0)
    const { data: dots } = brush.getImageData(0, 0, image.width, image.height)
    const light = Array.from({ length: image.width }, (_, x) => {
      let sum = 0
      for (let y = 0; y < image.height; y += 1) {
        const at = (y * image.width + x) * 4
        sum += dots[at]! + dots[at + 1]! + dots[at + 2]!
      }
      return sum / image.height / 3
    })
    return Math.max(...light.map((one, x) => Math.abs(one - (light[x - 1] ?? one))))
  }, shot.toString('base64'))
}

for (const size of [...SIZES, { width: 2560, height: 1440 }]) {
  test(`at ${size.width} the road fades out behind the words`, async ({ page }) => {
    await page.setViewportSize(size)
    await open(page, 'campaign')
    const band = page.locator('.doc-piece[data-kind="band"]')
    await band.scrollIntoViewIfNeeded()
    await band.locator('.doc-words').evaluate((words) => {
      words.style.visibility = 'hidden'
      // All white and of the size of the road, so that only how it fades is measured.
      const white = `<svg xmlns="http://www.w3.org/2000/svg" width="2008" height="783"><rect width="100%" height="100%" fill="#fff"/></svg>`
      const art = words.parentElement!.querySelector<HTMLElement>('.doc-art')!
      art.style.setProperty('--art', `url("data:image/svg+xml,${encodeURIComponent(white)}")`)
    })
    expect(await sharpestEdge(page, await band.screenshot())).toBeLessThan(2)
  })

  test(`at ${size.width} the piece of the opening stays off the face of the class`, async ({
    page
  }) => {
    await page.setViewportSize(size)
    for (const story of ['piece', 'pieceEnglish', 'signs']) {
      await open(page, story)
      const figure = page.locator('.doc-opening > .doc-figure')
      await figure.locator('img').waitFor()
      const at = await figure.evaluate((one) => {
        const edge = one.closest('.doc')!.getBoundingClientRect()
        const words = one.parentElement!.querySelector('.doc-words')!.getBoundingClientRect()
        const range = document.createRange()
        range.selectNodeContents(one.querySelector('figcaption')!)
        const caption = range.getBoundingClientRect()
        return {
          under: one.getBoundingClientRect().top >= words.bottom,
          right: (caption.right - edge.left) / edge.width
        }
      })
      expect(at.under).toBe(true)
      expect(at.right).toBeLessThan(0.6)
    }
  })
}

test('a gem shows the drawing of the tables on a plate close around it', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await open(page, 'mechanic')
  const plate = page.locator('[data-kind="feature"] [data-kind="gem"] .doc-plate').first()
  const inTable = await page.locator('thead .gem-stone img').first().getAttribute('src')
  await expect(plate.locator('img')).toHaveAttribute('src', inTable!)
  const sizes = await plate.evaluate((one) => [
    one.querySelector('img')!.getBoundingClientRect().width,
    one.getBoundingClientRect().width
  ])
  expect(sizes[0]).toBe(88)
  expect(sizes[1]).toBeLessThan(130)
})

test('what was not confirmed is as large as the rest of the table', async ({ page }) => {
  for (const story of ['mechanic', 'piece']) {
    await open(page, story)
    const letters = await page
      .locator('.doc table .doc-unsure')
      .first()
      .evaluate((one) =>
        [one, one.closest('tr')!.querySelector('td')!].map((each) => {
          const { fontSize, fontFamily } = getComputedStyle(each)
          return `${fontSize} ${fontFamily}`
        })
      )
    expect(letters[0]).toBe(letters[1])
  }
})

test('what the person opens shows its picture too', async ({ page }) => {
  await open(page, 'opened')
  const pictures = page.locator('.doc-figure img')
  await expect(pictures).toHaveCount(0)
  const closed = page.locator('.doc-spoiler')
  const count = await closed.count()
  expect(count).toBe(4)
  for (let left = count; left > 0; left -= 1) {
    await closed.first().click()
    await expect(pictures).toHaveCount(count - left + 1)
  }
})
