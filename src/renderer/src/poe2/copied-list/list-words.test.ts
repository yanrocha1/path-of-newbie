import { expect, it } from 'vitest'
import {
  orderCopies,
  type CopiedReason,
  type CopiedResult,
  type ListedCopy
} from '../../../../shared/poe2/copied-item'
import type { Poe2JudgedPlace, Poe2PieceJudgement } from '../../../../shared/poe2/engine'
import { textsIn } from '../i18n/texts'
import { sayOf, sayWarnings } from './list-words'

type Change = Partial<Omit<Poe2JudgedPlace['change'], 'gain'>>

/** As the list has it, from what the engine measured of an amulet. */
function listed(
  gain: { damage?: number; toughness?: number },
  change: Change,
  reasons: readonly CopiedReason[] = []
): ListedCopy {
  const answer = 'trade-off'
  const place = {
    slot: 'Amulet',
    out: null,
    answer,
    otherSetSkill: null,
    otherSetGroup: null,
    unsure: false,
    runes: [],
    anoint: null,
    change: { gain, worse: [], better: [], lacks: null, ...change }
  }
  const judgement = { answer, places: [place], withRunes: null, minion: false }
  const result: CopiedResult = {
    answer,
    of: null,
    alone: null,
    why: null,
    against: 'mine',
    wornUnknown: null,
    place: { slot: 'Amulet', out: null, skill: null },
    needs: [],
    reasons,
    moreWorse: 0,
    also: null,
    rewardsMayCover: false,
    endPenalty: false,
    withRunes: [],
    unsure: false,
    again: [],
    unread: null,
    missed: [],
    sale: null,
    search: null
  }
  const head = { name: 'Pretend', base: null, kind: 'amulet', rarity: 'rare', unusable: false }
  const [item] = orderCopies([
    {
      id: 'one',
      text: 'one',
      missed: [],
      head: head as ListedCopy['head'],
      found: { result, judgement: judgement as unknown as Poe2PieceJudgement }
    }
  ])
  return item!
}
const withSkill = (item: ListedCopy, damageSkill: string): ListedCopy => ({
  ...item,
  result: { ...item.result!, damageSkill }
})
const both = (item: ListedCopy): readonly string[] => [
  sayOf(item, textsIn('pt')),
  sayOf(item, textsIn('en'))
]

it('says what goes down, and "life" only when it is the life itself', () => {
  const taking = (...worse: string[]): readonly string[] =>
    both(listed({ damage: 0.2, toughness: -0.12 }, { worse: ['TotalEHP', ...worse] }))
  expect(taking('FireResist')).toEqual([
    'Mais dano, menos resistência a dano de fogo',
    'More damage, less fire resistance'
  ])
  expect(taking('ColdResist', 'FireResist')).toEqual([
    'Mais dano, menos resistências',
    'More damage, less resistances'
  ])
  expect(taking('Life')).toEqual(['Mais dano, menos vida', 'More damage, less life'])
  expect(taking('FireResist', 'Life')).toEqual([
    'Mais dano, menos vida e resistência a dano de fogo',
    'More damage, less life and fire resistance'
  ])
  expect(taking('EnergyShield')[0]).toBe('Mais dano, menos escudo de energia')
  // Of the armour or the evasion, which the numbers of a swap do not name.
  expect(taking()).toEqual(['Mais dano, menos vida efetiva', 'More damage, less effective life'])
})

it('says once what goes up too', () => {
  const fire = { is: 'number', what: 'fire', minion: false, before: 40, after: 70, better: true }
  const item = listed({ toughness: 0.1 }, { better: ['FireResist', 'TotalEHP'] }, [fire as never])
  expect(both(item)).toEqual(['Mais resistência a dano de fogo', 'More fire resistance'])
})

it('says what would be missing with an item that solves another need', () => {
  const reasons: readonly CopiedReason[] = [
    { is: 'mend', what: 'str', missing: 20, left: 0 },
    { is: 'lack', what: 'spirit', missing: 30 }
  ]
  const change = { lacks: { spirit: 30 }, mends: { str: { was: 20, left: 0 } } }
  const item = listed({ damage: -0.05 }, change, reasons)
  expect(both(item)).toEqual([
    'Resolve o que falta de Força, mas fica faltando Spirit',
    'Solves the missing Strength, but leaves you short of Spirit'
  ])
  expect(sayWarnings(item, textsIn('pt'))).toBe('Faltam 30 de Spirit')
  expect(both(listed({ damage: 0.2 }, { lacks: { dex: 5 } }))[0]).toBe(
    'Mais dano, mas fica faltando Destreza'
  )
})

it('says of which skill the damage is', () => {
  expect(both(withSkill(listed({ damage: 0.2 }, {}), 'Comet'))).toEqual([
    'Mais dano de Comet',
    'More damage of Comet'
  ])
})
