import { expect, it } from 'vitest'
import { variantsInPage } from './page-variants'

const FROM = '<link rel="canonical" href="https://maxroll.gg/poe2/build-guides/inventada">'
const PHASES = [
  { name: 'Campanha 1-30', gems: [{ name: 'Not a phase' }], note: 'a ] } here' },
  { id: 4, name: 'Meio &amp; fim' },
  { name: 'Final' }
]
const NAMES = ['Campanha 1-30', 'Meio & fim', 'Final']

it('reads only the names of the phases a saved guide lists, however deep its data is', () => {
  const inside = JSON.stringify({ variants: PHASES, other: { name: 'No' } })
  for (const data of [inside, JSON.stringify(inside), JSON.stringify(JSON.stringify(inside))]) {
    expect(variantsInPage(`<html>${FROM}<script>${data}</script></html>`)).toEqual({
      guide: 'https://maxroll.gg/poe2/build-guides/inventada',
      names: NAMES
    })
  }
})

it('says nothing of a page of another site, of one phase, or of a list cut short', () => {
  const data = JSON.stringify({ variants: PHASES })
  expect(variantsInPage(data)).toBeNull()
  expect(variantsInPage(`${FROM.replace('maxroll.gg', 'maxroll.gg.example')}${data}`)).toBeNull()
  expect(variantsInPage(`${FROM}{"variants":[{"name":"Only"}]}`)).toBeNull()
  expect(variantsInPage(`${FROM}{"variants":[{"name":"A"},{"name":"B"}`)).toBeNull()
  expect(variantsInPage(`${FROM}<p>variants</p>`)).toBeNull()
})

it('does not take long over a large page', () => {
  const started = Date.now()
  variantsInPage(`${FROM}${'<link '.repeat(300_000)}${'"variants":[{'.repeat(200_000)}`)
  expect(Date.now() - started).toBeLessThan(3_000)
})
