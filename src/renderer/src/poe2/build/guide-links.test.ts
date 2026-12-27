import { expect, it } from 'vitest'
import { guideOf } from './guide-links'

it.each([
  ['https://maxroll.gg/poe2/build-guides/invented', 'maxroll'],
  ['https://mobalytics.gg/poe-2/builds/invented', 'mobalytics'],
  ['https://maxroll.gg.example.com/poe2', undefined],
  ['https://me:pw@maxroll.gg/poe2', undefined],
  ['https://maxroll.gg:8443/poe2', undefined],
  ['http://maxroll.gg/poe2', undefined],
  ['https://constructor/', undefined],
  ['', undefined]
])('knows the guide of %s', (link, site) => {
  expect(guideOf(link)?.site).toBe(site)
})
