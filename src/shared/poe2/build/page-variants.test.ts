import { expect, it } from 'vitest'
import { phasesInPage as phasesInFile } from './page-variants'

const GUIDE = 'https://maxroll.gg/poe2/build-guides/inventada'
const END = '</body></html>'
/** Of a page that came whole. */
const phasesInPage = (page: string, ...came: readonly string[]) =>
  phasesInFile(
    `${page}${END}`,
    came.map((name) => ({ name, file: name }))
  )
const FROM = `<link rel="canonical" href="${GUIDE}">`
/** As the site writes them: a `>` inside a style, and a drawing before the name. */
const button = (name: string): string =>
  `<button type="button" role="radio" aria-checked="false" class="[&>svg]:size-4 flex"><svg><title>x</title></svg><span>${name}</span></button>`
const buttons = (...names: readonly string[]): string =>
  `<div role="radiogroup" class="tabs">${names.map(button).join('')}</div>`
const data = (...names: readonly string[]): string =>
  `<script>${JSON.stringify(JSON.stringify({ variants: names.map((name) => ({ name, gems: [{ name: 'No' }] })) }))}</script>`
const PHASES = ['Ato 1-3', 'Ato 4', 'Mapas &amp; fim'] as const
const list = (...names: readonly string[]) => ({ guide: GUIDE, is: 'list', names })

it('takes the phases of the buttons, and not the larger list of another planner', () => {
  const others = data('A', 'B', 'C', 'D', 'E')
  expect(phasesInPage(`${FROM}${others}${buttons(...PHASES)}`)).toEqual(
    list('Ato 1-3', 'Ato 4', 'Mapas & fim')
  )
  // The same buttons again further down, and the switch of the sets of weapons.
  const more = `<p>texto</p>${buttons(...PHASES)}${buttons('I', 'II')}${buttons('Weapon Set 1', 'Weapon Set 2')}`
  expect(phasesInPage(`${FROM}${buttons(...PHASES)}${more}`)).toEqual(
    list('Ato 1-3', 'Ato 4', 'Mapas & fim')
  )
})

it('goes by the data only to tell which of the buttons are the phases', () => {
  const two = `${buttons('Final', 'Mapas')}<h2>x</h2>${buttons('Campanha', 'Budget')}`
  expect(phasesInPage(`${FROM}${two}`)).toEqual({ guide: GUIDE, is: 'unread' })
  expect(phasesInPage(`${FROM}${data('Mapas', 'Final')}${two}`)).toEqual(list('Final', 'Mapas'))
})

it('takes for phases only the buttons with names of phases, or of files that came', () => {
  for (const names of [
    ['Dark', 'Light'],
    ['Softcore', 'Hardcore'],
    ['Newest', 'Oldest', 'Top'],
    ['Recentes', 'Mais votados']
  ]) {
    expect(phasesInPage(`${FROM}${buttons(...names)}`, 'Lich - Campaign')).toMatchObject({
      is: 'none'
    })
    const both = `${buttons(...names)}<p>x</p>${buttons(...PHASES)}`
    expect(phasesInPage(`${FROM}${both}`)).toEqual(list('Ato 1-3', 'Ato 4', 'Mapas & fim'))
  }
  for (const names of [
    ['Early Game', 'Midgame'],
    ['Campaign', 'Early Game', 'Aspirational'],
    ['Act 1-3', 'Act 4-6', 'Endgame', 'Min Max']
  ]) {
    expect(phasesInPage(`${FROM}${buttons(...names)}`)).toEqual(list(...names))
  }
  const odd = `${FROM}${buttons('Ember', 'Frost')}`
  expect(phasesInPage(odd, 'Lich - Ember', 'Lich - Frost')).toEqual(list('Ember', 'Frost'))
  expect(phasesInPage(odd, 'Lich - Ember')).toMatchObject({ is: 'none' })
})

it('tells a page that ends before its end, whatever it lists', () => {
  const page = `${FROM}<body>${buttons(...PHASES)}`
  const cut = `${FROM}<body><div role="radiogroup">${button('Ato 1-3')}${button('Ato 4')}<button role="ra`
  for (const text of [page, cut, `${page}</body>`]) {
    expect(phasesInFile(text)).toEqual({ guide: GUIDE, is: 'cut' })
  }
  expect(phasesInFile(`${page}</BODY>\n</html>\n<!-- note -->\n`)).toMatchObject({ is: 'list' })
})

it('says it could not read them when it is not sure, and that there are none when there are none', () => {
  expect(phasesInPage(`${FROM}${data('A', 'B')}<p>x</p>`)).toMatchObject({ is: 'unread' })
  expect(phasesInPage(`${FROM}${buttons('Ato 4', '')}`)).toMatchObject({ is: 'unread' })
  expect(phasesInPage(`${FROM}<p>variants</p>${data('Only')}`)).toMatchObject({ is: 'none' })
  expect(phasesInPage(`${FROM}${buttons('I', 'II')}`)).toMatchObject({ is: 'none' })
})

it('says nothing of a page of another site', () => {
  expect(phasesInPage(buttons(...PHASES))).toBeNull()
  const other = FROM.replace('maxroll.gg', 'maxroll.gg.example')
  expect(phasesInPage(`${other}${buttons(...PHASES)}`)).toBeNull()
})

it('does not take long over a large page', () => {
  const started = Date.now()
  phasesInPage(
    `${FROM}${'<link '.repeat(300_000)}${'"variants":[{'.repeat(200_000)}${'<a b="'.repeat(200_000)}${button('A').repeat(50_000)}`
  )
  expect(Date.now() - started).toBeLessThan(3_000)
})
