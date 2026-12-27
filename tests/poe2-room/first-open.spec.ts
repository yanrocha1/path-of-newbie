// The first time a tab opens: the press is answered at once, nothing freezes and nothing jumps.
import { expect, test } from '@playwright/test'

/** About how much slower than this one the PC of who plays may be. */
const SLOWER = 4
const LONGEST_MS = 200
/** The block of the open tab changes place, and nothing else. */
const ONLY_THE_TAB = 0.005

test('Build opens for the first time without freezing or jumping', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/fixtures.html?id=poe2/screens/AllScreens:shop&theme=dark')
  await page.locator('.poe2 .tab-band [data-tab="build"]').waitFor()
  // The fixture puts the invented build twice, 0.9 s apart.
  await page.waitForTimeout(3000)
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: SLOWER })
  const seen = await page.evaluate(async () => {
    const tasks: number[] = []
    const moved: number[] = []
    const shifts = new PerformanceObserver((list) =>
      moved.push(...list.getEntries().map((entry) => (entry as unknown as { value: number }).value))
    )
    shifts.observe({ type: 'layout-shift' })
    new PerformanceObserver((list) =>
      tasks.push(...list.getEntries().map(({ duration }) => duration))
    ).observe({ type: 'longtask' })
    const tab = document.querySelector<HTMLElement>('.tab-band [data-tab="build"]')!
    tab.click()
    await new Promise((done) => requestAnimationFrame(() => setTimeout(done)))
    const isLit = tab.getAttribute('aria-current') === 'page'
    await new Promise((done) => setTimeout(done, 3000))
    return { isLit, longest: Math.max(0, ...tasks), moved: moved.reduce((a, b) => a + b, 0) }
  })
  await expect(page.locator('.build .sync-line')).toBeAttached()
  expect(seen.isLit).toBe(true)
  expect(seen.moved).toBeLessThan(ONLY_THE_TAB)
  expect(seen.longest).toBeLessThan(LONGEST_MS)
})
