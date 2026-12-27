import { expect, it } from 'vitest'
import { isLaterVersion, isReleaseAddress, readVersionFile } from './version-file'

const FILE = {
  schema: 1,
  version: '0.4.1',
  link: 'https://drive.google.com/file/d/abc/view',
  sha256: 'A'.repeat(64),
  size: 1000,
  notes: { 'pt-BR': ['Uma coisa.'], en: ['One thing.'] }
}
const read = (more: object) => readVersionFile(JSON.stringify({ ...FILE, ...more }))

it('reads a version, and nothing while there is none', () => {
  expect(read({})).toEqual({
    version: '0.4.1',
    link: FILE.link,
    file: { sha256: 'a'.repeat(64), size: 1000 },
    notes: { pt: ['Uma coisa.'], en: ['One thing.'] }
  })
  expect(read({ version: null, link: null, sha256: null, size: null })).toBe('none')
})

it('knows a later version from an older one or from no version', () => {
  expect(isLaterVersion('0.4.1', '0.4.0')).toBe(true)
  expect(isLaterVersion('0.10.0', '0.9.9')).toBe(true)
  expect(isLaterVersion('1.0.0', '0.99.99')).toBe(true)
  for (const older of ['0.4.0', '0.3.9', '0.4', '0.4.1-beta', 'v0.4.1', '00.4.1', '']) {
    expect(isLaterVersion(older, '0.4.0')).toBe(false)
  }
})

it('takes a link only from the short list, and only a plain one', () => {
  const good = [
    'https://github.com/someone/app/releases/download/v1/app.exe',
    'https://release-assets.githubusercontent.com/x',
    'https://objects.githubusercontent.com/x'
  ]
  for (const link of good) {
    expect(read({ link })).toMatchObject({ link })
  }
  const refused = [
    'http://github.com/x',
    'https://github.com.evil.example/x',
    'https://evil.example/github.com',
    'https://github.com@evil.example/x',
    'https://me@github.com/x',
    'https://github.com:8443/x',
    'https://gist.githubusercontent.com/x',
    'https://docs.google.com/x',
    'file:///C:/x.exe',
    'javascript:alert(1)',
    'ms-settings:',
    `https://github.com/${'x'.repeat(500)}`,
    '',
    7,
    null
  ]
  for (const link of refused) {
    expect(read({ link })).toBe('bad')
  }
})

it('lets the app itself ask only GitHub Releases, and where GitHub keeps the files', () => {
  for (const good of [
    'https://github.com/some-one/an.app/releases/download/v0.4.3/Setup.exe',
    `https://release-assets.githubusercontent.com/x?sig=${'a'.repeat(1_500)}`,
    'https://objects.githubusercontent.com/x'
  ]) {
    expect(isReleaseAddress(good)).toBe(true)
  }
  for (const refused of [
    'https://drive.google.com/file/d/abc/view',
    'https://github.com/login?return_to=x',
    'https://github.com/a/b/releases/tag/v1',
    'https://github.com/a/b/raw/main/x.exe',
    'https://github.com/a/b/releases/download/v1/../../../../c/d/raw/x.exe',
    'https://raw.githubusercontent.com/a/b/main/x.exe',
    'http://github.com/a/b/releases/download/v1/x.exe',
    'https://github.com:444/a/b/releases/download/v1/x.exe',
    'https://me@github.com/a/b/releases/download/v1/x.exe',
    'https://github.com.evil.example/a/b/releases/download/v1/x.exe',
    'file:///C:/x.exe',
    'not an address',
    `https://objects.githubusercontent.com/${'x'.repeat(5_000)}`
  ]) {
    expect(isReleaseAddress(refused)).toBe(false)
  }
})

it('uses nothing of a file that is not the expected one', () => {
  expect(readVersionFile('<html>')).toBe('bad')
  expect(readVersionFile('[]')).toBe('bad')
  expect(readVersionFile('null')).toBe('bad')
  expect(read({ schema: 2 })).toBe('bad')
  expect(read({ version: '0.4.1<b>' })).toBe('bad')
  expect(read({ version: undefined })).toBe('bad')
})

it('does not promise to check a file nobody described well', () => {
  for (const more of [
    { sha256: 'zz' },
    { sha256: null },
    { size: 0 },
    { size: '9' },
    { size: 1.5 }
  ]) {
    expect(read(more)).toMatchObject({ version: '0.4.1', file: null })
  }
})

it('cuts the news and takes away what nobody sees', () => {
  const long = 'a'.repeat(500)
  const found = read({
    notes: {
      'pt-BR': [`um\n\u202edois\u0000  três`, 7, long, 'quarta'],
      en: 'not a list'
    }
  })
  expect(found).toMatchObject({ notes: { pt: ['um dois três', `${'a'.repeat(139)}…`], en: [] } })
  expect(read({ notes: null })).toMatchObject({ notes: { pt: [], en: [] } })
})
