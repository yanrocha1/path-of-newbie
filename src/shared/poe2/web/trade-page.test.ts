import { expect, it } from 'vitest'
import { tradePage } from './trade-page'

it.each([
  'https://www.pathofexile.com/trade',
  'https://www.pathofexile.com/trade2',
  'https://www.pathofexile.com/trade2/search/poe2/Standard/abc?x=1#y',
  'https://pathofexile.com/pt/trade2',
  'https://br.pathofexile.com/trade2/exchange',
  'https://pathofexile2.com/trade',
  'https://pathofexile2.com/trade/search/poe2/Runes%20of%20Aldur/abc-_=',
  'https://pathofexile2.com/pt-br/trade/search',
  'https://pathofexile.tw/trade2',
  'https://poe2.kakaogames.com/trade',
  'https://poe.kakaogames.com/trade2'
])('knows the trade site: %s', (address) => {
  expect(tradePage(address)).toBe(address)
})

it.each([
  ['http://www.pathofexile.com/trade2', 'https://www.pathofexile.com/trade2'],
  ['https://WWW.PathOfExile.com./Trade2', 'https://www.pathofexile.com/Trade2'],
  ['https://a:b@www.pathofexile.com:8443/trade2', 'https://www.pathofexile.com/trade2'],
  ['https://www.pathofexile.com/x/../trade2', 'https://www.pathofexile.com/trade2'],
  ['https://www.pathofexile.com//%74rade2', 'https://www.pathofexile.com//%74rade2']
])('reads the real address, not how it is written: %s', (written, opens) => {
  expect(tradePage(written)).toBe(opens)
})

it.each([
  '/%74rade2/search/poe2/x%FF',
  '/pt/tr%61de2/search/%FF',
  '/%74rade2/%ZZ',
  '/trade2/%',
  '/%2574rade2',
  '/%25252574rade2/%FF',
  '/%%37%34rade2',
  '/%2Ftrade2',
  '/pt%2Ftrade2%2Fsearch',
  '/pt%252Ftrade2',
  '/%5Ctrade2',
  '/%FF/..%2Ftrade2',
  '/forum/%252e%252e%252ftrade2',
  '/trade2/..%2Fforum',
  '/%2E%2Ftrade2',
  '/trade2%3Fx',
  '/trade2%00'
])('reads a path written in codes, even with a broken one: %s', (path) => {
  const address = `https://www.pathofexile.com${path}`
  expect(tradePage(address)).toBe(new URL(address).href)
})

it('reads the longest coded path at once', () => {
  const start = performance.now()
  expect(tradePage(`https://www.pathofexile.com/%${'25'.repeat(4_000)}74rade2`)).not.toBeNull()
  expect(tradePage(`https://www.pathofexile.com/${'%25'.repeat(2_700)}`)).toBeNull()
  expect(performance.now() - start).toBeLessThan(500)
})

it.each([
  'https://pathofexile.com.evil.com/trade2',
  'https://www.pathofexile.com@evil.com/trade2',
  'https://evil.com/https://www.pathofexile.com/trade2',
  'https://evil.com/?to=https://www.pathofexile.com/trade2',
  'https://evilpathofexile.com/trade2',
  'https://www.pathofexile.com.br/trade2',
  // A Cyrillic "а".
  'https://www.pаthofexile.com/trade2',
  'https://kakaogames.com/trade',
  'https://other.kakaogames.com/trade',
  'ftp://www.pathofexile.com/trade2',
  'javascript:location="https://www.pathofexile.com/trade2"',
  'file://www.pathofexile.com/trade2',
  'https://www.pathofexile.com/',
  'https://www.pathofexile.com/forum/trade',
  'https://www.pathofexile.com/trade-rules',
  'https://www.pathofexile.com/%',
  'https://www.pathofexile.com/forum/%74rade2/%FF',
  'https://www.pathofexile.com/%74rade-rules',
  'https://www.pathofexile.com/trade2.html',
  'https://pathofexile2.com/',
  'www.pathofexile.com/trade2',
  '',
  null
])('leaves any other address alone: %s', (address) => {
  expect(tradePage(address)).toBeNull()
})
