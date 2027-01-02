import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { expect, it } from 'vitest'
import { ptFound } from '../i18n/pt-found'
import { ptWorn } from '../i18n/pt-worn'

const root = path.resolve(import.meta.dirname, '..')

it('every text of the page is said somewhere', () => {
  const code = readdirSync(root, { recursive: true, encoding: 'utf8' })
    .filter((file) => /\.tsx?$/.test(file) && !/i18n|\.test\./.test(file))
    .map((file) => readFileSync(path.join(root, file), 'utf8'))
    .join('\n')
  const keys = Object.keys({ ...ptFound, ...ptWorn })
  expect(keys.filter((key) => !new RegExp(`\\b${key}\\b`).test(code))).toEqual([])
})
