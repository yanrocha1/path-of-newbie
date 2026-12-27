// Before erasing, the person sees what goes and what stays, side by side.
import { expect, test } from '@playwright/test'

for (const width of [1093, 1440, 1920]) {
  test(`what is erased and what stays ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: Math.round((width * 9) / 16) })
    await page.goto('/fixtures.html?id=poe2/live/with-the-game:settingsData&theme=dark')
    const goes = page.getByRole('region', { name: 'Apaga', exact: true })
    const stays = page.getByRole('region', { name: 'Fica', exact: true })
    await stays.scrollIntoViewIfNeeded()
    await goes.scrollIntoViewIfNeeded()
    // Less than a pixel may be lost to rounding.
    await expect(goes).toBeInViewport({ ratio: 0.99 })
    await expect(stays).toBeInViewport({ ratio: 0.99 })
    await expect(goes).toContainText('Seu apelido')
    await expect(stays).toContainText('Suas builds')
    const [left, right] = [await goes.boundingBox(), await stays.boundingBox()]
    expect(right!.y).toBe(left!.y)
    expect(right!.x).toBeGreaterThan(left!.x + left!.width)
  })
}
