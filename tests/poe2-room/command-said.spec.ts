// What a command does is said by the app, over the whole command, and never guessed.
import { expect, test } from '@playwright/test'

const CASES = [
  [
    'asksRun',
    'Mostra os nomes do que há em …\\My Games\\Path of Exile 2.',
    '| Sort-Object LastWriteTime'
  ],
  [
    'asksErase',
    'Apaga …\\Path of Exile 2\\bruxa-antiga.filter.',
    'Remove-Item "C:\\Users\\Jogador'
  ],
  ['asksUnknown', 'Não sei dizer o que este comando faz.', 'npx pretend-tool --fix --all'],
  ['asksUnknownEnglish', 'I cannot tell what this command does.', 'npx pretend-tool --fix --all']
] as const

for (const width of [1093, 1440, 1920]) {
  for (const [id, does, raw] of CASES) {
    test(`${id} ${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height: Math.round((width * 9) / 16) })
      await page.goto(`/fixtures.html?id=poe2/access/Access:${id}&theme=dark`)
      // On a busy computer the page is still opening after the few seconds of an expect.
      await page.waitForFunction(
        () => document.documentElement.dataset.fixtureState === 'ready',
        undefined,
        { timeout: 60_000 }
      )
      await page.locator('.access-does').waitFor({ timeout: 60_000 })
      const said = page.locator('.access-does')
      const command = page.locator('.access-target')
      await expect(said).toContainText(does)
      await expect(said).toContainText(id.endsWith('English') ? 'deny it' : 'negue')
      await expect(command).toContainText(raw)
      await expect(said).toBeInViewport({ ratio: 1 })
      await expect(command).toBeInViewport({ ratio: 1 })
      expect(await command.evaluate((box) => box.scrollHeight <= box.clientHeight + 1)).toBe(true)
      const size = (box: Element): number => Number.parseFloat(getComputedStyle(box).fontSize)
      expect(await command.evaluate(size)).toBeLessThan(await said.evaluate(size))
    })
  }
}
