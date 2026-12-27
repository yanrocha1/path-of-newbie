import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { numbersIn, shownNumbersIn, type NumbersTable } from '../../../shared/poe2/build-tools'
import { pobCode } from '../paths/apart-offers'
import { PRETEND_XML } from '../swap/swap-pretend.test-support'
import { noteNumbersAsked } from './asked-for-numbers'
import { withWorkshop, type PretendMain } from './build-tools-pretend.test-support'

/** Their skill is the second of the file: the first is one an item grants, which the engine takes out
 *  as it loads. */
const XML = PRETEND_XML.replace('mainSocketGroup="1"', 'mainSocketGroup="2"')
  .replace('ascendClassName="Lich"', 'ascendClassName="Blood Mage"')
  .replace(
    '<Skill enabled="true" removed="true"><Gem nameSpec="Despair" gemId="Metadata/Items/Gems/SkillGemDespair"/></Skill>',
    '<Skill enabled="true" source="Item:7:Focus"><Gem nameSpec="Despair" gemId="Metadata/Items/Gems/SkillGemDespair"/></Skill>'
  )
  .replace('nodes="1,2,3,4,5"', 'nodes="1,2,3,4,5,20"')
const GRANTED = 21

const theirs: PretendMain = { name: 'Contagion', place: 1, damage: 155 }
const granted: PretendMain = { name: 'Into the Breach', place: 2, damage: 0 }
const hasPoint = (xml: string): boolean => new RegExp(`nodes="[^"]*\\b${GRANTED}\\b`).test(xml)
/** A list with theirs and, once the point is taken, the skill it grants after it. */
const byPlace = (xml: string, asked = 1): PretendMain =>
  hasPoint(xml) && asked === 2 ? granted : theirs

const tableIn = (text: string): NumbersTable => {
  const table = numbersIn(text)
  if (!table) {
    throw new Error(`no table in: ${text}`)
  }
  return table
}
const POINT = { changes: [{ kind: 'point', add: 'Blood Power' }] }
const RING = 'Rarity: Rare\nNew Loop\nSapphire Ring\n--------\n+55 to maximum Life'

beforeEach(() => void vi.spyOn(console, 'error').mockImplementation(() => {}))
afterEach(() => {
  vi.restoreAllMocks()
  noteNumbersAsked('chat', '')
})

it.each([
  ['the place of the file is of another skill in the engine', byPlace],
  [
    'the engine itself ends on the skill that came along',
    (xml: string, asked?: number) => (asked === undefined && hasPoint(xml) ? granted : theirs)
  ]
])('keeps the main skill of the player when an ascendancy point grants one: %s', (_, mainSkill) =>
  withWorkshop(async ({ store, ask, lending }) => {
    lending.mainSkill = mainSkill
    await store.importCode(pobCode(XML))
    const { ok, text } = await ask('try_changes', { asked: 'numbers', ...POINT })
    expect(ok, text).toBe(true)
    const { now, options } = tableIn(text)
    expect([now.skill, options[0]?.skill]).toEqual(['Contagion', 'Contagion'])
    expect([now.values.main_skill_dps, options[0]?.values.main_skill_dps]).toEqual([155, 155])
    expect([now.values.total_dps, options[0]?.values.total_dps]).toEqual([null, null])
    // Nothing changed: not even who asks for numbers sees a table.
    expect(shownNumbersIn(text)).toBeNull()
  })
)

it('says that it does not know, never a loss, when the engine only gives the other skill', () =>
  withWorkshop(async ({ store, ask, lending }) => {
    lending.mainSkill = (xml) => (hasPoint(xml) ? { ...granted, damage: 20 } : theirs)
    await store.importCode(pobCode(XML))
    const { text } = await ask('try_changes', { asked: 'numbers', ...POINT })
    expect(tableIn(text).options[0]?.values.main_skill_dps).toBeNull()
    expect(text).toContain('main_skill_dps: 155 | not informed\n')
    expect(text).not.toContain('loses in main_skill_dps')
    // It says so, instead of naming a skill that is not the one measured.
    expect(tableIn(text).options[0]?.skill).toBe('Into the Breach')
    expect(text).toContain('The main skill "Contagion" is not found after this change')
  }))

it('says nothing of a skill that left when it is still there, or when another one was said', () =>
  withWorkshop(async ({ store, ask, lending }) => {
    lending.mainSkill = byPlace
    await store.importCode(pobCode(XML))
    expect((await ask('try_changes', POINT)).text).not.toContain('is not found after')
  }))

it('shows the numbers only for a swap or for who asked for them', () =>
  withWorkshop(async ({ store, ask }) => {
    await store.importCode(pobCode(XML))
    const isShown = async (args: object): Promise<boolean> => {
      const { ok, text } = await ask('try_changes', args)
      expect(ok, text).toBe(true)
      return shownNumbersIn(text) !== null
    }
    const swap = { changes: [{ kind: 'item', slot: 'Ring 1', text: RING }] }
    expect(await isShown({ asked: 'swap', ...swap })).toBe(true)
    expect(await isShown({ asked: 'numbers', ...swap })).toBe(true)
    expect(await isShown({ asked: 'guidance', ...swap })).toBe(false)
    // Forgotten or said in another way: who asked of a swap never misses it.
    expect(await isShown(swap)).toBe(true)
    expect(await isShown({ asked: 'Comparison', ...swap })).toBe(true)
    expect(await isShown(POINT)).toBe(false)
    // Points to take swap nothing, whatever the AI says of the question.
    expect(await isShown({ asked: 'swap', ...POINT })).toBe(false)
    // The same build as the one of the call is no other build.
    const same = { options: [{ build: 'current', ...POINT }] }
    expect(await isShown({ asked: 'swap', ...same })).toBe(false)
    expect(shownNumbersIn((await ask('see_build', {})).text)).toBeNull()
    expect(shownNumbersIn((await ask('see_build', { show_numbers: 'true' })).text)).not.toBeNull()
    expect(shownNumbersIn((await ask('see_build', { show_numbers: true })).text)).not.toBeNull()
  }))

it('goes by the words of the player where they are clear, whatever the AI says of them', () =>
  withWorkshop(async ({ store, ask, lending }) => {
    // The point changes a number, so that only the question keeps the table away.
    lending.mainSkill = (xml) => (hasPoint(xml) ? { ...theirs, damage: 200 } : theirs)
    await store.importCode(pobCode(XML))
    const isShown = async (words: string, args: object): Promise<boolean> => {
      noteNumbersAsked('chat', words)
      return shownNumbersIn((await ask('try_changes', args)).text) !== null
    }
    const swap = { changes: [{ kind: 'item', slot: 'Ring 1', text: RING }] }
    expect(await isShown('E este?', { asked: 'numbers', ...POINT })).toBe(true)
    for (const asked of [undefined, 'guidance', 'swap', 'numbers']) {
      expect(await isShown('Que pontos eu pego agora?', { asked, ...POINT })).toBe(false)
      for (const words of [
        'Quanto muda o dano se eu trocar este anel?',
        'Me mostra os números',
        'Compara as duas builds',
        'Vale a pena esta gema?'
      ]) {
        expect(await isShown(words, { asked, ...swap }), `${words} ${asked}`).toBe(true)
      }
    }
    noteNumbersAsked('chat', 'Me mostra os números da minha build')
    expect(shownNumbersIn((await ask('see_build', {})).text)).not.toBeNull()
  }))

it('never tells the AI that a table with nothing in it was drawn, nor that it is a secret', () =>
  withWorkshop(async ({ store, ask, lending }) => {
    lending.mainSkill = byPlace
    await store.importCode(pobCode(XML))
    const { text } = await ask('try_changes', { asked: 'numbers', ...POINT })
    expect(text).toContain(
      'No number that matters and is known on both sides changed, so no table is drawn'
    )
    expect(text).not.toContain('The player already sees this table')
    expect(text).not.toContain('without listing numbers')
  }))
