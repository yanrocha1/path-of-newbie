import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { numbersIn, offerIn, type NumbersTable } from '../../../shared/poe2/build-tools'
import { treeIn } from '../../../shared/poe2/build'
import { decodePobCode } from '../build/pob-decode'
import { parsePob2Xml } from '../build/pob-parser'
import { PRETEND_XML } from '../swap/swap-pretend.test-support'
import { withWorkshop } from './build-tools-pretend.test-support'
import { pobCode } from '../paths/apart-offers'

const RING = 'Rarity: Rare\nNew Loop\nSapphire Ring\n--------\n+55 to maximum Life'
const [, SET_TWO = ''] = /(<SkillSet id="2">[\s\S]*?<\/SkillSet>)/.exec(PRETEND_XML) ?? []
const TREE_TWO = `<Spec treeVersion="0_4" title="nodes='9'" nodes="1,2,3,4,5">`
/** The same build in three stages: levels 20, 40 and 70. */
const STAGED_XML = PRETEND_XML.replace('<SkillSet id="1">', '<SkillSet id="1" title="Level 20">')
  .replace(
    SET_TWO,
    `${SET_TWO.replace('id="2"', 'id="2" title="Level 40"')}${SET_TWO.replace('id="2"', 'id="3" title="Level 70"')}`
  )
  .replace(
    '<Spec treeVersion="0_4" nodes="1,2"/>',
    '<Spec treeVersion="0_4" title="Level 20" nodes="1,2"/>'
  )
  .replace(TREE_TWO, TREE_TWO.replace("nodes='9'", 'Level 40'))
  .replace('</Tree>', '<Spec treeVersion="0_4" title="Level 70" nodes="1,2,3,4,5,6"/></Tree>')

const tableIn = (text: string): NumbersTable => {
  const table = numbersIn(text)
  if (!table) {
    throw new Error(`no table in: ${text}`)
  }
  return table
}
const nodesAt = (xml: string, index: number): readonly number[] =>
  treeIn(parsePob2Xml(xml, { kind: 'code', importedAt: '' }), index)?.nodes ?? []

beforeEach(() => void vi.spyOn(console, 'error').mockImplementation(() => {}))
afterEach(() => void vi.restoreAllMocks())

it('changes this stage and the later ones, never the one already played, and keeps the file at its own stage', () =>
  withWorkshop(async ({ store, ask, offers }) => {
    await store.importCode(pobCode(STAGED_XML))
    const tried = await ask('try_changes', {
      level: 40,
      options: [
        {
          name: 'Other way',
          changes: [
            { kind: 'point', add: 'New Power' },
            {
              kind: 'support',
              skill: 'Contagion',
              remove: 'Swift Affliction I',
              add: 'Magnified Area II'
            },
            { kind: 'item', slot: 'Ring 1', text: RING }
          ]
        }
      ]
    })
    expect(tried.ok, tried.text).toBe(true)
    const { now, options } = tableIn(tried.text)
    expect([now.level, options[0]?.level]).toEqual([40, 40])
    expect(options[0]?.values.life).toBeGreaterThan(now.values.life ?? 0)
    expect(tried.text).toContain('wins in')
    expect(tried.text).toContain('The later stages of the build changed too')
    expect(tried.text).toContain('gives back 0 passive points')
    expect(tried.text).toContain('does not measure how it feels to play')

    const id =
      offerIn((await ask('offer_build', { build: options[0]?.draft, name: 'Other way' })).text) ??
      ''
    const xml = decodePobCode((await offers.code(id))!)
    expect(nodesAt(xml, 1)).toEqual([1, 2])
    expect(nodesAt(xml, 2)).toContain(8)
    expect(nodesAt(xml, 3)).toContain(8)
    const build = parsePob2Xml(xml, { kind: 'code', importedAt: '' })
    expect(build.character.level).toBe(42)
    expect(build.sets.activeTreeIndex).toBe(2)
    const supports = build.sets.skills.map(({ groups }) =>
      groups.flatMap(({ supportGems }) => supportGems.map(({ name }) => name))
    )
    expect(supports).toEqual([[], ['Magnified Area II'], ['Magnified Area II']])
    expect(await offers.get(id)).toMatchObject({
      apart: null,
      // The build has one set of pieces for all its stages, so the ring is of all of them.
      path: { name: 'Other way', since: null },
      before: { level: 40, values: { life: now.values.life } },
      after: { level: 40, values: { life: options[0]?.values.life } }
    })
    expect(await store.getCurrentXml()).toBe(STAGED_XML.trim())
  }))

it('says from which stage on the path is another', () =>
  withWorkshop(async ({ store, ask, offers }) => {
    await store.importCode(pobCode(STAGED_XML))
    const changes = [{ kind: 'point', add: 'New Power' }]
    const { options } = tableIn((await ask('try_changes', { level: 40, changes })).text)
    const said = await ask('offer_build', { build: options[0]?.draft, name: 'The point' })
    expect(await offers.get(offerIn(said.text) ?? '')).toMatchObject({
      path: { since: { level: 40 }, changes: { list: [{ kind: 'points' }] } }
    })
  }))

it('goes on from a draft at another level with both measured there', () =>
  withWorkshop(async ({ store, ask, offers }) => {
    await store.importCode(pobCode(STAGED_XML))
    const changes = [{ kind: 'item', slot: 'Ring 1', text: RING }]
    const first = tableIn((await ask('try_changes', { level: 40, changes })).text)
    const next = await ask('try_changes', {
      build: first.options[0]?.draft,
      level: 70,
      changes: [{ kind: 'level', value: 75 }]
    })
    expect(next.ok, next.text).toBe(true)
    const draft = tableIn(next.text).options[0]?.draft
    const id = offerIn((await ask('offer_build', { build: draft, name: 'Later' })).text) ?? ''
    expect(await offers.get(id)).toMatchObject({ before: { level: 70 }, after: { level: 75 } })
  }))

it('changes the ascendancy, gives its points back and takes the new ones', () =>
  withWorkshop(async ({ store, ask, offers }) => {
    await store.importCode(
      pobCode(PRETEND_XML.replaceAll('nodes="1,2,3,4,5"', 'nodes="1,2,3,4,5,13"'))
    )
    const tried = await ask('try_changes', {
      changes: [
        { kind: 'ascendancy', add: 'blood mage' },
        { kind: 'point', add: 'Blood Power' }
      ]
    })
    expect(tried.ok, tried.text).toBe(true)
    expect(tried.text).toContain('the 1 of Lich were given back')
    expect(tried.text).toContain('gives back 1 passive points and takes 1 others')
    const draft = tableIn(tried.text).options[0]?.draft
    const id = offerIn((await ask('offer_build', { build: draft, name: 'Blood' })).text) ?? ''
    expect(await offers.get(id)).toMatchObject({
      apart: null,
      path: { changes: { list: [{ kind: 'ascendancy', in: 'Blood Mage' }, { kind: 'points' }] } }
    })
    expect(nodesAt(decodePobCode((await offers.code(id))!), 2).toSorted((a, b) => a - b)).toEqual([
      1, 2, 3, 4, 5, 20, 21
    ])
    const wrong = await ask('try_changes', { changes: [{ kind: 'ascendancy', add: 'Deadeye' }] })
    expect(wrong.ok).toBe(false)
    expect(wrong.text).toContain('Blood Mage')
  }))

it('compares with another build as it is, and says when a way is not better', () =>
  withWorkshop(async ({ store, ask }) => {
    await store.importCode(pobCode(PRETEND_XML))
    const with55 = tableIn(
      (await ask('try_changes', { changes: [{ kind: 'item', slot: 'Ring 1', text: RING }] })).text
    ).options[0]?.draft
    const { ok, text } = await ask('try_changes', {
      build: with55,
      options: [
        { name: 'The guide', build: 'current' },
        { name: 'Same', changes: [{ kind: 'level', value: 42 }] }
      ]
    })
    expect(ok, text).toBe(true)
    expect(tableIn(text).options.map(({ values }) => values.life)).toEqual([1020, 1065])
    expect(text).toContain('wins in nothing; loses in life. Not better: it only loses.')
    expect(text).toContain('Not better: nothing that matters changes.')
  }))
