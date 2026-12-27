import { expect, it } from 'vitest'
import { handsBuildOver, isVideoLink, linkInWords } from './build-in-text'

it('finds the address in what was written', () => {
  expect(linkInWords('quero esta: pobb.in/AbCd12.')).toBe('https://pobb.in/AbCd12')
  expect(linkInWords('(http://maxroll.gg/poe2/build-guides/a?b=1#c)')).toBe(
    'https://maxroll.gg/poe2/build-guides/a?b=1#c'
  )
  expect(linkInWords('eu jogo no nível 12')).toBeNull()
  expect(linkInWords('a.b')).toBeNull()
})

it('prefers the guide among other links, and reads one pasted twice', () => {
  const guide = 'https://maxroll.gg/poe2/build-guides/minha'
  expect(linkInWords(`https://youtu.be/abc ${guide}`)).toBe(guide)
  expect(linkInWords(`${guide}${guide}`)).toBe(guide)
  expect(linkInWords(`https://guia.example/?de=${guide}`)).toBe(`https://guia.example/?de=${guide}`)
  expect(linkInWords('é no maxroll.gg')).toBe('https://maxroll.gg')
  expect(linkInWords('https://um.example/a https://dois.example/b')).toBe('https://um.example/a')
})

it('knows a video by its site, not by its words', () => {
  expect(isVideoLink('https://m.youtube.com/watch?v=1')).toBe(true)
  expect(isVideoLink('https://youtu.be/abc')).toBe(true)
  expect(isVideoLink('https://notyoutube.com/a')).toBe(false)
  expect(isVideoLink('https://guia.example/youtube.com')).toBe(false)
})

it('takes a message that only hands over a build', () => {
  for (const text of [
    'https://pobb.in/AbCd12',
    'quero esta build, está aqui: https://maxroll.gg/poe2/build-guides/minha-build-guide',
    'https://mobalytics.gg/poe-2/builds/minha-build',
    'mobalytics.gg/poe-2/profile/abc/builds/minha-build',
    'https://poe.ninja/poe2/pob/1a2b3c'
  ]) {
    expect(handsBuildOver(text), text).toBe(true)
  }
})

it('leaves questions and other pages to the AI', () => {
  for (const text of [
    'essa build é boa? https://pobb.in/AbCd12',
    `${'conta para mim '.repeat(8)} https://pobb.in/AbCd12`,
    'https://maxroll.gg/poe2/news/novidades',
    'https://maxroll.gg/d4/build-guides/outra',
    'https://www.pathofexile.com/forum',
    'minha build é boa',
    ''
  ]) {
    expect(handsBuildOver(text), text).toBe(false)
  }
})
