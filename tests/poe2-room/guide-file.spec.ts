// The downloaded guide alone in a browser without internet: the same parts and pictures, a menu that
// goes and lights, and not one request or line of code.
import { writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { expect, test } from '@playwright/test'

for (const story of ['campaign', 'piece', 'steps']) {
  test(`${story}: the file works by itself`, async ({ page, context }, info) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto(`/fixtures.html?id=poe2/documents/Documents:${story}&theme=dark`)
    await page.waitForFunction(() => document.documentElement.dataset.fixtureState === 'ready')
    await page.evaluate(() => {
      window.api.poe2Documents.save = async ({ name, html }) => {
        document.documentElement.dataset.savedFile = html
        return { saved: name }
      }
    })
    await page.locator('.docs-tools button:nth-child(3)').click()
    await page.waitForFunction(() => document.documentElement.dataset.savedFile, null, {
      timeout: 25_000
    })
    const html = await page.evaluate(() => document.documentElement.dataset.savedFile!)
    const parts = await page.locator('.doc-menu button').allTextContents()
    const file = info.outputPath(`${story}.html`)
    await writeFile(file, html)

    const alone = await context.newPage()
    const asked: string[] = []
    const wrong: string[] = []
    alone.on('request', (request) => {
      if (!/^(?:file|data):/.test(request.url())) {
        asked.push(request.url())
      }
    })
    alone.on('console', (message) => wrong.push(message.text()))
    await alone.emulateMedia({ reducedMotion: 'reduce' })
    await context.setOffline(true)
    await alone.goto(pathToFileURL(file).href)
    const stops = alone.locator('.doc-menu a')
    await expect(stops).toHaveText(parts)
    for (let at = 0; at < parts.length; at += 1) {
      await stops.nth(at).click()
      const top = await alone.evaluate(
        () => document.querySelector('.doc-menu')!.getBoundingClientRect().top
      )
      expect(Math.round(top)).toBe(0)
    }
    await stops.first().click()
    await expect(stops.first()).not.toHaveCSS('box-shadow', 'none')
    await expect(stops.last()).toHaveCSS('box-shadow', 'none')
    const broken = await alone
      .locator('img')
      .evaluateAll((all) => all.filter((one) => !(one as HTMLImageElement).naturalWidth).length)
    expect({ asked, wrong, broken }).toEqual({ asked: [], wrong: [], broken: 0 })
    expect(await alone.locator('.doc-figure').count()).toBe(
      story === 'campaign' ? 1 : story === 'piece' ? 6 : 0
    )
    await alone.screenshot({ path: info.outputPath(`${story}.png`), fullPage: true })
  })
}

test('a large photo goes small into the file, and once for all its places', async ({ page }) => {
  // As large as one of the wiki: nothing here speaks to it.
  await page.addInitScript(() => {
    let made: string | null = null
    const photo = (): string => {
      const canvas = document.createElement('canvas')
      canvas.width = 1600
      canvas.height = 900
      const brush = canvas.getContext('2d')!
      const dots = brush.createImageData(1600, 900)
      // No pattern in it, as in a photo: otherwise it would already be small.
      let seed = 7
      for (let at = 0; at < dots.data.length; at += 1) {
        seed = (seed * 48_271) % 2_147_483_647
        dots.data[at] = at % 4 === 3 ? 255 : seed % 256
      }
      brush.putImageData(dots, 0, 0)
      return canvas.toDataURL('image/png')
    }
    globalThis.poe2RealPicture = async (key: string) =>
      key.endsWith('.jpg') ? (made ??= photo()) : null
  })
  await page.goto('/fixtures.html?id=poe2/documents/Documents:sameTwice&theme=dark')
  await page.waitForFunction(() => document.documentElement.dataset.fixtureState === 'ready')
  const html = await page.evaluate(async () => {
    const saved = new Promise<string>((done) => {
      window.api.poe2Documents.save = async ({ name, html }) => {
        done(html)
        return { saved: name }
      }
    })
    document.querySelector<HTMLElement>('.docs-tools button:nth-child(3)')!.click()
    return saved
  })
  const photos = [...html.matchAll(/--photo-\d+:url\("([^"]+)"\)/g)].map(([, one]) => one!)
  expect(photos).toHaveLength(1)
  expect(html.split(photos[0]!)).toHaveLength(2)
  const width = await page.evaluate(async (address) => {
    const image = new Image()
    image.src = address
    await image.decode()
    return image.naturalWidth
  }, photos[0]!)
  expect(width).toBe(960)
  await page.setContent(html)
  const shown = await page.locator('.doc-figure img').evaluateAll((all) =>
    all.map((one) => {
      const { width, height } = one.getBoundingClientRect()
      return [width <= 960 && width > 200, Math.abs(width / height - 16 / 9) < 0.02]
    })
  )
  expect(shown).toEqual([
    [true, true],
    [true, true]
  ])
})
