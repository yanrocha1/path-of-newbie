import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { expect, it } from 'vitest'

const FOLDER = path.resolve('src/renderer/src/poe2/i18n')

// The files are spread into one: a key in two of them loses one of its texts, and nothing warns.
it.each(['pt', 'en'])('writes each text of %s under a name of its own', (language) => {
  const files = readdirSync(FOLDER).filter((name) =>
    new RegExp(String.raw`^${language}(?:-[\w-]+)?\.ts$`).test(name)
  )
  const keys = files.flatMap((name) =>
    [...readFileSync(path.join(FOLDER, name), 'utf8').matchAll(/^ {2}(\w+):/gm)].map(
      ([, key]) => key
    )
  )
  expect(keys.length).toBeGreaterThan(1000)
  expect(keys.filter((key, at) => keys.indexOf(key) !== at)).toEqual([])
})
