import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { expect, it } from 'vitest'

const ROOT = resolve(import.meta.dirname, '../../../..')
const PLACES = ['src/main', 'src/shared', 'src/preload', 'src/renderer/src', 'src/cli']

function* sources(folder: string): Generator<string> {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const path = join(folder, entry.name)
    if (entry.isDirectory()) {
      yield* sources(path)
    } else if (/\.tsx?$/.test(entry.name) && !/\.test(-support)?\.tsx?$/.test(entry.name)) {
      yield path
    }
  }
}

// REGRAS.md: the trade site is asked only for an item the person copied or asked the AI for. A new name
// here breaks the rule.
it('one file asks the trade site, and only the copied item and the tools of the AI lead to it', () => {
  // Each file is read once: there are thousands.
  const asking: string[] = []
  const leading: string[] = []
  for (const path of PLACES.flatMap((place) => [...sources(join(ROOT, place))])) {
    const text = readFileSync(path, 'utf8')
    const name = relative(ROOT, path).replaceAll('\\', '/')
    if (/api\/trade2?\b/.test(text)) {
      asking.push(name)
    }
    if (
      /\b(?:createTradeSite|openTradeValues|createTradeValueDesk|createTradeTurns|createTradeTools|runTradeTool|createTradeMarket|tradeMarket)\b/.test(
        text
      )
    ) {
      leading.push(name)
    }
  }
  expect(asking).toEqual(['src/main/poe2/trade-value/trade-site.ts'])
  expect(leading.toSorted()).toEqual([
    'src/main/ipc/register-core-handlers/register-core-handlers.ts',
    'src/main/poe2/app-tools.ts',
    'src/main/poe2/build-tools/build-tools-ipc.ts',
    'src/main/poe2/shopping/shopping-ipc.ts',
    'src/main/poe2/trade-tools/trade-market.ts',
    'src/main/poe2/trade-tools/trade-tools-door.ts',
    'src/main/poe2/trade-tools/trade-tools.ts',
    'src/main/poe2/trade-value/index.ts',
    'src/main/poe2/trade-value/trade-site.ts',
    'src/main/poe2/trade-value/trade-turns.ts',
    'src/main/poe2/trade-value/trade-value-desk.ts'
  ])
})
