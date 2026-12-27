import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { numbersIn, offerIn, type NumbersTable } from '../../../shared/poe2/build-tools'
import { decodePobCode } from '../build/pob-decode'
import { PRETEND_XML } from '../swap/swap-pretend.test-support'
import { withWorkshop } from './build-tools-pretend.test-support'
import { pobCode } from '../paths/apart-offers'
import { notePasted } from './pasted-builds'

const RING = 'Rarity: Rare\nNew Loop\nSapphire Ring\n--------\n+55 to maximum Life'
const tableIn = (text: string): NumbersTable => {
  const table = numbersIn(text)
  if (!table) {
    throw new Error(`no table in: ${text}`)
  }
  return table
}

beforeEach(() => void vi.spyOn(console, 'error').mockImplementation(() => {}))
afterEach(() => void vi.restoreAllMocks())

it('tells the numbers and the contents of the build in use, as of the build', () =>
  withWorkshop(async ({ store, ask }) => {
    await store.importCode(pobCode(PRETEND_XML))
    const { ok, text } = await ask('see_build', {})
    expect(ok).toBe(true)
    expect(tableIn(text)).toMatchObject({
      now: { of: 'build', level: 42, penalty: 60, values: { life: 1020 } }
    })
    expect(text).toContain('Skill: Contagion')
    expect(text).toContain('Old Loop')
  }))

it('compares several options in one call, and leaves the build in use as it was', () =>
  withWorkshop(async ({ store, ask }) => {
    await store.importCode(pobCode(PRETEND_XML))
    const { ok, text } = await ask('try_changes', {
      options: [
        {
          name: 'Ring',
          changes: [
            { kind: 'item', slot: 'Ring 1', text: RING },
            {
              kind: 'support',
              skill: 'Contagion',
              remove: 'Swift Affliction I',
              add: 'Magnified Area II'
            }
          ]
        },
        {
          name: 'Level',
          changes: [
            { kind: 'level', value: 60 },
            { kind: 'point', add: 'New Power' }
          ]
        }
      ]
    })
    expect(ok, text).toBe(true)
    const table = tableIn(text)
    expect(table.now.values.life).toBe(1020)
    expect(table.options.map(({ name }) => name)).toEqual(['Ring', 'Level'])
    expect(table.options[0]?.values.life).toBe(1065)
    expect(table.options[0]?.values.fire_resistance).toBe(40)
    expect(table.options[0]?.values.max_fire_hit).toBeNull()
    expect(await store.getCurrentXml()).toBe(PRETEND_XML.trim())
    expect(await store.listKept()).toHaveLength(1)
  }))

it('goes on from a draft of the same chat only', () =>
  withWorkshop(async ({ store, ask }) => {
    await store.importCode(pobCode(PRETEND_XML))
    const changes = [{ kind: 'item', slot: 'Ring 1', text: RING }]
    const [draft = ''] = tableIn((await ask('try_changes', { changes })).text).options.map(
      (one) => one.draft
    )
    const next = await ask('try_changes', { build: draft, changes: [{ kind: 'level', value: 50 }] })
    expect(tableIn(next.text).now.values.life).toBe(1065)
    expect((await ask('see_build', { build: draft }, 'another chat')).ok).toBe(false)
  }))

it('says what to correct, and keeps the other options', () =>
  withWorkshop(async ({ store, ask }) => {
    await store.importCode(pobCode(PRETEND_XML))
    const item = (text: string, slot = 'Ring 1') => ({ changes: [{ kind: 'item', slot, text }] })
    const unknown = await ask('try_changes', {
      options: [item('Rarity: Rare\nGhost\nMoonlit Doughnut\n--------\n+5 to maximum Life')]
    })
    expect(unknown).toMatchObject({
      ok: false,
      text: expect.stringContaining('not an item the engine knows')
    })
    expect((await ask('try_changes', { options: [item(RING, 'Helmet')] })).text).toContain(
      'goes in: Ring 1, Ring 2'
    )
    const point = await ask('try_changes', { changes: [{ kind: 'point', add: 'New Powr' }] })
    expect(point.text).toContain('New Power')
    const mixed = await ask('try_changes', { options: [item(RING), item(RING, 'Hat')] })
    expect(mixed.ok).toBe(true)
    expect(tableIn(mixed.text).options).toHaveLength(1)
    expect(mixed.text).toContain('There is no place "Hat"')
  }))

it('refuses a support the engine would leave out without a word', () =>
  withWorkshop(async ({ store, ask, lending }) => {
    await store.importCode(pobCode(PRETEND_XML))
    const changes = [
      {
        kind: 'support',
        skill: 'Contagion',
        remove: 'Swift Affliction I',
        add: 'Magnified Area II'
      }
    ]
    expect((await ask('try_changes', { changes })).ok).toBe(true)
    lending.refusesSupports = true
    const refused = await ask('try_changes', { changes })
    expect(refused).toMatchObject({
      ok: false,
      text: expect.stringContaining('does not accept Magnified Area II')
    })
  }))

it('gives way to an item copied meanwhile and still answers', () =>
  withWorkshop(async ({ store, ask, lending }) => {
    await store.importCode(pobCode(PRETEND_XML))
    let loads = 0
    lending.onLoad = () => {
      loads += 1
      lending.copied = loads === 1
    }
    expect((await ask('see_build', {})).ok).toBe(true)
    expect(loads).toBe(2)
  }))

it('tries once more when the engine falls, and then says it in plain words', () =>
  withWorkshop(async ({ store, ask, lending }) => {
    await store.importCode(pobCode(PRETEND_XML))
    let falls = 1
    lending.onLoad = () => {
      falls -= 1
      if (falls >= 0) {
        throw new Error('C:/secret/place: process gone')
      }
    }
    expect((await ask('see_build', {})).ok).toBe(true)
    falls = 9
    const failed = await ask('try_changes', { changes: [{ kind: 'level', value: 77 }] })
    expect(failed.ok).toBe(false)
    expect(failed.text).toContain('could not calculate')
    expect(failed.text).not.toContain('secret')
  }))

it('ends in time, and goes on from what was calculated when asked again', () =>
  withWorkshop(
    async ({ store, ask, lending }) => {
      await store.importCode(pobCode(PRETEND_XML))
      const options = [51, 52].map((value) => ({ changes: [{ kind: 'level', value }] }))
      lending.onLoad = (xml) =>
        xml.includes('level="52"') ? new Promise((done) => setTimeout(done, 400)) : undefined
      const late = await ask('try_changes', { options })
      expect(late.text).toContain('Call the same tool again')
      lending.onLoad = () => {}
      const before = lending.loaded.length
      expect(tableIn((await ask('try_changes', { options })).text).options).toHaveLength(2)
      expect(lending.loaded.length - before).toBe(1)
    },
    { mostTimeMs: 200 }
  ))

it('begins a build from nothing without one in use', () =>
  withWorkshop(async ({ ask, store }) => {
    expect((await ask('see_build', {})).text).toContain('No build is in use')
    const made = await ask('new_build', {
      class: 'ranger',
      main_skill: 'lightning arrow',
      level: '30'
    })
    expect(made.ok, made.text).toBe(true)
    expect(tableIn(made.text)).toMatchObject({ now: { of: 'new', level: 30 }, options: [] })
    const wrong = await ask('new_build', {
      class: 'Rangr',
      main_skill: 'Lightning Arrow',
      level: 30
    })
    expect(wrong.text).toContain('Ranger')
    expect(await store.listKept()).toEqual([])
  }))

it('opens only what the person sent in the same chat', () =>
  withWorkshop(async ({ ask }) => {
    expect((await ask('see_build', { build: 'pasted' }, 'nothing-sent')).ok).toBe(false)
    notePasted('pasting', `take this ${pobCode(PRETEND_XML)}`)
    const { ok, text } = await ask('see_build', { build: 'pasted' }, 'pasting')
    expect(ok, text).toBe(true)
    expect(tableIn(text).now.level).toBe(42)
    expect((await ask('see_build', { build: 'https://pobb.in/abc' }, 'pasting')).ok).toBe(false)
  }))

it('says why it knows nothing of the person, and never uses the build in their place', () =>
  withWorkshop(
    async ({ store, ask }) => {
      await store.importCode(pobCode(PRETEND_XML))
      const { ok, text } = await ask('see_build', { build: 'person' })
      expect(ok).toBe(false)
      expect(text).toContain('has not let the AI know')
    },
    { person: 'not-allowed' }
  ))

it('offers a change as a path of the build, and nothing changes before the click', () =>
  withWorkshop(async ({ store, ask, offers }) => {
    await store.importCode(pobCode(PRETEND_XML))
    const changes = [{ kind: 'item', slot: 'Ring 1', text: RING }]
    const { now, options } = tableIn((await ask('try_changes', { changes })).text)
    const said = await ask('offer_build', { build: options[0]?.draft, name: 'With the ring' })
    expect(said.text).toMatch(/^NOT SAVED YET.*use it or to keep it/m)
    const id = offerIn(said.text) ?? ''
    const [build] = await store.listKept()
    expect(await offers.get(id)).toMatchObject({
      apart: null,
      kept: false,
      path: {
        name: 'With the ring',
        changes: { list: [{ kind: 'item', slot: 'Ring 1', in: { name: 'New Loop' } }] }
      },
      before: { values: now.values },
      after: { values: options[0]?.values }
    })
    expect(await store.getCurrentXml()).toBe(PRETEND_XML.trim())
    expect(await offers.list(build!.id)).toHaveLength(1)

    await offers.use(build!.id, id)
    expect(await store.listKept()).toHaveLength(1)
    expect(await store.getCurrentXml()).toContain('+55 to maximum Life')
    expect(await store.getCurrentXml()).toBe(decodePobCode((await offers.code(id))!))

    // On that path, the next one is still measured against the guide's original.
    const next = tableIn(
      (await ask('try_changes', { changes: [{ kind: 'point', add: 'New Power' }] })).text
    )
    const second = offerIn(
      (await ask('offer_build', { build: next.options[0]?.draft, name: 'And the point' })).text
    )
    expect(await offers.get(second ?? '')).toMatchObject({ before: { values: now.values } })
    await offers.use(build!.id, 'original')
    expect(await store.getCurrentXml()).toBe(PRETEND_XML.trim())
  }))

it('keeps a build of another class only by the click, beside the one in use, and takes back that one alone', () =>
  withWorkshop(async ({ store, ask, offers }) => {
    await store.importCode(pobCode(PRETEND_XML))
    const made = await ask('new_build', {
      class: 'Ranger',
      main_skill: 'Lightning Arrow',
      level: 30
    })
    const [draft = ''] = /draft-\d+/.exec(made.text) ?? []
    const id = offerIn((await ask('offer_build', { build: draft, name: 'With a bow' })).text) ?? ''
    expect(await store.listKept()).toHaveLength(1)
    expect(await offers.get(id)).toMatchObject({
      apart: { className: 'Ranger', ascendancy: null, level: 30 },
      kept: false,
      path: { name: 'With a bow' }
    })

    // Two clicks at once keep one.
    await Promise.all([offers.keep(id), offers.keep(id)])
    const kept = await store.listKept()
    expect(kept.map(({ label, current }) => [label, current])).toEqual([
      [expect.any(String), true],
      ['With a bow', false]
    ])
    expect(await store.getCurrentXml()).toBe(PRETEND_XML.trim())
    const saved = await store.openKept(kept[1]!.id)
    expect(saved?.xml).toBe(decodePobCode((await offers.code(id))!))

    expect(await offers.undo(id)).toEqual({ ok: true })
    expect(await store.listKept()).toHaveLength(1)
    expect(await store.getCurrentXml()).toBe(PRETEND_XML.trim())
    expect(await offers.get('0b9f6c1e-2d3a-4b5c-8d7e-9f0a1b2c3d4e')).toBeNull()
  }))

it('does not take back a kept build that changed after', () =>
  withWorkshop(async ({ store, ask, offers }) => {
    await store.importCode(pobCode(PRETEND_XML))
    const id = offerIn((await ask('offer_build', { build: 'current', name: 'Copy' })).text) ?? ''
    await offers.keep(id)
    const other = (await store.listKept()).find(({ current }) => !current)!
    const build = await store.use(other.id)
    const xml = (await store.getCurrentXml())!
    await store.saveOver(xml, build, xml.replace('As &lt;they&gt;', 'Mine'))
    expect(await offers.undo(id)).toEqual({ ok: false, reason: 'changed-since' })
    expect(await store.listKept()).toHaveLength(2)
  }))

it('puts the first build in use, as there is no other', () =>
  withWorkshop(async ({ store, ask, offers }) => {
    const made = await ask('new_build', {
      class: 'Ranger',
      main_skill: 'Lightning Arrow',
      level: 30
    })
    const [draft = ''] = /draft-\d+/.exec(made.text) ?? []
    const id = offerIn((await ask('offer_build', { build: draft, name: 'New one' })).text) ?? ''
    await offers.keep(id)
    expect(await store.listKept()).toMatchObject([{ label: 'New one', current: true }])
  }))

it('stops an AI that asks without end', () =>
  withWorkshop(async ({ ask }) => {
    const all = await Promise.all(Array.from({ length: 31 }, () => ask('see_build', {})))
    expect(all.at(-1)?.text).toContain('Too many calculations')
  }))

it.each([
  ['base', 'sapphire ring', 'Sapphire Ring: Ring'],
  ['modifier', 'maximum life', 'to maximum Life'],
  ['support', 'magnified area', 'Magnified Area II'],
  ['passive', 'new powr', 'New Power'],
  // Without its own level, its base is what asks; the engine's list says neither.
  ['unique', 'andvarius', 'no level of its own: these are of its base'],
  ['unique', "berek's grip", 'asks: level 42'],
  ['unique', "berek's grip", '+(10-20)% to Cold and Lightning Resistances'],
  ['base', 'raider plate', 'asks: level 16, 28 Strength; Armour 150; up to 4 runes'],
  ['base', 'iron ring', 'asks: no minimum level; always has: Adds 1 to 4 Physical Damage'],
  // By Path of Building's own rule: round(5 + (3 - 3) * 1.7) + 4 is 9, and 5 + (90 - 3) * 1.7 + 4 is 157.
  ['skill', 'leap slam', 'and 157 Strength at gem level 20'],
  ['skill', 'ice nova', 'Conjure a wave of ice in all directions'],
  ['support', 'adhesive grenades ii', 'attribute: Dexterity; Supports Grenade Skills'],
  ['rune', 'desert rune', 'in armour (level 15): +']
])('finds the right names of a %s', (kind, text, expected) =>
  withWorkshop(async ({ ask }) => {
    const found = await ask('find_names', { kind, text })
    expect(found.ok).toBe(true)
    expect(found.text).toContain(expected)
  })
)
