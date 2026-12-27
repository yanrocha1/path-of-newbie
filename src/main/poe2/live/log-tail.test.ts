import { appendFile, mkdtemp, open, rm, truncate, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { readNextLines, type LogPlace } from './log-tail'

let folder: string
let log: string
let place: LogPlace | null

beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'poe2-log-'))
  log = path.join(folder, 'Client.txt')
  place = null
})
afterEach(() => rm(folder, { recursive: true, force: true }))

/** Everything new, and whether it is of another file. */
async function next(): Promise<{ text: string; isNewFile: boolean }> {
  let text = ''
  let isNewFile = false
  for (;;) {
    const piece = await readNextLines(log, place)
    if (!piece) {
      return { text, isNewFile }
    }
    place = piece.place
    text += piece.text
    isNewFile ||= piece.isNewFile
  }
}

it('reads only what is new, and a line only when it is whole', async () => {
  await writeFile(log, 'one\r\ntwo\r\nthr')
  expect(await next()).toEqual({ text: 'one\r\ntwo\r\n', isNewFile: false })
  expect(await next()).toEqual({ text: '', isNewFile: false })
  await appendFile(log, 'ee\r\n')
  expect(await next()).toEqual({ text: 'three\r\n', isNewFile: false })
})

it('reads while the game keeps the file open', async () => {
  const game = await open(log, 'a')
  try {
    await game.write('one\n')
    expect((await next()).text).toBe('one\n')
    await game.write('two\n')
    expect((await next()).text).toBe('two\n')
  } finally {
    await game.close()
  }
})

it('reads a big one in pieces without losing or cutting a letter', async () => {
  const text = Array.from({ length: 60_000 }, (_, at) => `línea número ${at} é maçã\n`).join('')
  await writeFile(log, `${text}${'x'.repeat(10)}`)
  expect((await next()).text === text).toBe(true)
})

it('begins again in a file that was emptied or put in its place', async () => {
  await writeFile(log, 'one\ntwo\n')
  await next()
  await truncate(log, 0)
  expect(await next()).toEqual({ text: '', isNewFile: true })
  await writeFile(log, 'aaa\nbbb\nccc\n')
  expect((await next()).text).toBe('aaa\nbbb\nccc\n')
  await writeFile(log, 'ddd\neee\nfff\nggg\n')
  expect(await next()).toEqual({ text: 'ddd\neee\nfff\nggg\n', isNewFile: true })
})

it('goes past something that never ends', async () => {
  await writeFile(log, `${'x'.repeat(3 * 1024 * 1024)}\nlast\n`)
  // Its end is not the beginning of a line: read as one, it could say anything.
  expect((await next()).text).toBe('last\n')
})

it('says when there is no file', async () => {
  await expect(readNextLines(log, null)).rejects.toMatchObject({ code: 'ENOENT' })
})

it('knows another file by its beginning and by what was read last', async () => {
  const middle = 'x'.repeat(600)
  await writeFile(log, `one\n${middle}\nlast\n`)
  await next()
  for (const [first, last] of [
    ['two', 'last'],
    ['two', 'best']
  ]) {
    await writeFile(log, `${first}\n${middle}\n${last}\nmore\n`)
    expect(await next()).toEqual({
      text: `${first}\n${middle}\n${last}\nmore\n`,
      isNewFile: true
    })
    await writeFile(log, `${first}\n${middle}\n${last}\n`)
    await next()
  }
})
