import { expect, it } from 'vitest'
import { headOfItem } from '../../../shared/poe2/copied-item'
import type { Poe2PieceAnswer } from '../../../shared/poe2/engine'
import { parsePob2Xml } from '../build/pob-parser'
import type { KeptPiece } from './judged-place'
import { resultOfCopy } from './result-of-copy'

const GREATCLUB =
  'Item Class: Two Hand Maces\nRarity: Rare\nDoom Crack\nFelled Greatclub\n--------\nItem Level: 80\n--------\n+60 to maximum Life'
const CLUB: KeptPiece = { slot: 'Weapon 1', name: 'Storm Song', kind: 'mace' }
const SECOND: KeptPiece = { slot: 'Weapon 2', name: 'Dusk Song', kind: 'mace' }

/** The build ends with two maces; the engine had both in the hands. */
const goal = (id: number, name: string, line: string): string =>
  `<Item id="${id}">Rarity: RARE\n${name}\nWooden Club\nImplicits: 0\n${line}</Item>`
const build = parsePob2Xml(
  `<PathOfBuilding2><Build level="90" targetVersion="0_1" className="Warrior" mainSocketGroup="1"/><Tree activeSpec="1"><Spec title="W" treeVersion="1_0" nodes=""/></Tree><Skills activeSkillSet="1"><SkillSet id="1"/></Skills><Items activeItemSet="1">${goal(1, 'Goal One', '+90 to maximum Life')}${goal(2, 'Goal Two', '+10 to maximum Mana')}<ItemSet id="1"><Slot name="Weapon 1" itemId="1"/><Slot name="Weapon 2" itemId="2"/></ItemSet></Items></PathOfBuilding2>`,
  { kind: 'file', importedAt: '2026-12-28T00:00:00.000Z', fileName: 'mine.xml' }
)
const measured = (answer: Poe2PieceAnswer, outToo: string | null = 'Goal Two, Wooden Club') => {
  const place = {
    slot: 'Weapon 1',
    out: 'Storm Song, Wooden Club',
    ...(outToo && { outToo }),
    otherSetSkill: null,
    otherSetGroup: null,
    answer,
    unsure: false,
    runes: [],
    anoint: null,
    change: { gain: {}, worse: [], better: [], lacks: {} }
  }
  const judged = { answer, reason: null, facts: null, unread: [], withRunes: null, places: [place] }
  return { status: 'calculated', phaseKey: '', values: { judged, numbers: null, also: null } }
}
const said = (reading: object, kept: readonly KeptPiece[]) =>
  resultOfCopy(
    { reading, kept, level: 90, itemSetId: '1' } as never,
    { text: GREATCLUB, head: headOfItem(GREATCLUB), missed: [] },
    { build, shownPhase: null }
  ).result

it.each(['not-better', 'trade-off', 'better'] as const)(
  'says which hand it does not know, and nothing against the piece of the build there: %s',
  (answer) => {
    const result = said(measured(answer), [CLUB])
    expect(result).toMatchObject({
      answer: 'alone',
      alone: { slot: 'Weapon 2', why: 'unknown', goal: 'Goal One' },
      place: { slot: 'Weapon 1', out: null },
      against: null,
      sale: null
    })
    expect(JSON.stringify(result)).not.toContain('Goal Two')
  }
)

it('compares with both hands when the person said what is in each, and with one when only that comes off', () => {
  expect(said(measured('not-better'), [CLUB, SECOND])).toMatchObject({
    answer: 'not-better',
    place: { outToo: 'Goal Two, Wooden Club' },
    against: 'mine'
  })
  expect(said(measured('better', null), [CLUB])).toMatchObject({ answer: 'better', alone: null })
})
