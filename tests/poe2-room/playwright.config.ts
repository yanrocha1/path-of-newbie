import { defineConfig } from '@playwright/test'

// ORCA_BACKGROUND_LAUNCH=1 node node_modules/@playwright/test/cli.js test --config tests/poe2-room/playwright.config.ts
const PAGES = 'http://127.0.0.1:5198'
const vite = (task: string): string =>
  `node node_modules/vite/bin/vite.js ${task} --config tests/poe2-room/vite.config.mts`

export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.ts',
  outputDir: '../../test-results/poe2-room',
  fullyParallel: true,
  // More than the waits inside a page, or a busy computer would read as a broken page.
  timeout: 180_000,
  // Mostly waiting for the pages to settle.
  workers: Number(process.env.POE2_ROOM_WORKERS ?? 6),
  reporter: 'line',
  use: {
    baseURL: PAGES,
    headless: true,
    contextOptions: { reducedMotion: 'reduce' },
    launchOptions: {
      ...(process.env.ORCA_FIXTURES_BROWSER
        ? { executablePath: process.env.ORCA_FIXTURES_BROWSER }
        : {}),
      // With the scrollbars the person sees, which take their own room.
      ...(process.env.POE2_ROOM_BARS ? { ignoreDefaultArgs: ['--hide-scrollbars'] } : {})
    }
  },
  webServer: {
    command: `${vite('build')} && ${vite('preview')}`,
    cwd: '../..',
    url: `${PAGES}/fixtures.html`,
    reuseExistingServer: Boolean(process.env.POE2_ROOM_SERVER),
    timeout: 180_000
  }
})
