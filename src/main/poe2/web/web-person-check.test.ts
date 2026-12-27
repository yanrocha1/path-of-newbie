import { afterEach, expect, it } from 'vitest'
import { asksForPerson, forgetPersonCheck, readPersonCheck } from './web-person-check'

afterEach(() => forgetPersonCheck(7))

it('knows a site’s check by its header, however it is written', () => {
  readPersonCheck(7, { 'CF-Mitigated': ['Challenge'] })
  expect(asksForPerson(7)).toBe(true)
  expect(asksForPerson(8)).toBe(false)
})

it('forgets it once the site gives the page, and never takes another refusal for it', () => {
  readPersonCheck(7, { 'cf-mitigated': ['challenge'] })
  readPersonCheck(7, { 'content-type': ['text/html'] })
  expect(asksForPerson(7)).toBe(false)
  readPersonCheck(7, { 'cf-mitigated': ['block'], server: ['challenge'] })
  expect(asksForPerson(7)).toBe(false)
  readPersonCheck(7, undefined)
  expect(asksForPerson(7)).toBe(false)
})
