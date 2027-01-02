// The name of a symbol never takes the Esc from the field or the window under it.
import { expect, test, type Page } from '@playwright/test'

const settings = 'dialog.settings-window[open]'

async function open(page: Page, id: string): Promise<void> {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(`/fixtures.html?id=${encodeURIComponent(id)}&theme=dark`)
  await page.waitForFunction(() => document.documentElement.dataset.fixtureState === 'ready')
  await page.locator(settings).waitFor()
}

async function showTip(page: Page): Promise<void> {
  // Resting on the symbol already, the mouse would open nothing.
  await page.mouse.move(0, 0)
  await page.locator(settings).getByRole('button', { name: 'Fechar Ajustes' }).hover()
  await page.locator('.poe2-tip[data-state$="open"]').waitFor()
}

test('the first Esc clears the search and the next one closes the settings', async ({ page }) => {
  await open(page, 'poe2/screens/approved-screens:settingsGeneral')
  const search = page.locator('.settings-menu input[type="search"]')
  await search.fill('som')
  await showTip(page)
  await page.keyboard.press('Escape')
  await expect(search).toHaveValue('')
  await expect(page.locator(settings)).toHaveCount(1)
  await showTip(page)
  await page.keyboard.press('Escape')
  await expect(page.locator(settings)).toHaveCount(0)
})

test('Esc gives up choosing a shortcut and the settings stay', async ({ page }) => {
  await open(page, 'poe2/settings/WholeSetting:simple')
  await page.getByRole('button', { name: 'Trocar atalho' }).first().click()
  const choosing = page.getByRole('button', { name: 'Aperte as teclas…' })
  await expect(choosing).toBeFocused()
  await showTip(page)
  await page.keyboard.press('Escape')
  await expect(choosing).toHaveCount(0)
  await expect(page.locator(settings)).toHaveCount(1)
})
