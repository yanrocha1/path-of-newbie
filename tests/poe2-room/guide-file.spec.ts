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
      story === 'campaign' ? 2 : story === 'piece' ? 3 : 0
    )
    await alone.screenshot({ path: info.outputPath(`${story}.png`), fullPage: true })
  })
}
