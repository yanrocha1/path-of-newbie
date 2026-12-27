import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { expect, it } from 'vitest'

const SRC = path.resolve(import.meta.dirname, '../../..')
const LOADED = /^(?:import|export)\s+(?!type\b)[^;'"]*?from\s+'(\.[^']+)'/gm

/** Every file of ours that one file loads as it starts. */
function loadedBy(file: string, seen = new Set<string>()): Set<string> {
  const found = [`${file}.ts`, path.join(file, 'index.ts')].find((one) => existsSync(one))
  if (found && !seen.has(found)) {
    seen.add(found)
    for (const [, from = ''] of readFileSync(found, 'utf8').matchAll(LOADED)) {
      loadedBy(path.resolve(path.dirname(found), from), seen)
    }
  }
  return seen
}

// Orca's small processes load these three, and the build on every system fails past a size: each part of
// 0.5 fitted alone, and together they did not.
it.each(['codex', 'opencode', 'claude-settings'])(
  'keeps the tools and the permissions out of what %s.ts loads',
  (ai) => {
    const loaded = [...loadedBy(path.join(import.meta.dirname, ai))].map((one) =>
      path.relative(SRC, one).replaceAll('\\', '/')
    )
    expect(loaded).toContain(`main/poe2/ai/${ai}.ts`)
    expect(
      loaded.filter((one) =>
        /poe2\/(access|(build|trade)-tools\/(?!tool-names)|engine|paths)/.test(one)
      )
    ).toEqual([])
  }
)
