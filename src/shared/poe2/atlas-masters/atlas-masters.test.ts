import { describe, expect, it } from 'vitest'
import { masters, nextOption, orderOf, REFUSED, STRONG, type MasterMarks } from './atlas-masters'

const [hilda, doryani] = [masters[0]!, masters[1]!]
const marks = (placed: readonly number[], options: MasterMarks['options'] = {}): MasterMarks => ({
  placed,
  options
})
const nextOf = (
  placed: readonly number[],
  options?: MasterMarks['options'],
  master = hilda
): readonly unknown[] => {
  const next = nextOption(master, marks(placed, options))
  return [next?.option.name.text, next?.instead?.option?.name.text, next?.isFar]
}

describe('the options of the masters', () => {
  it('says the four of each with their row and number, and hides none of them', () => {
    const all = masters.flatMap((master) => orderOf(master, marks([])))
    expect(all.map(({ row, name, effects }) => [row, name.text, effects.en[0]?.text])).toEqual([
      [1, 'Mighty Prey', '25% chance to upgrade Map Bosses to Powerful Map Bosses'],
      [1, 'Breeding Season', '15% increased Rare Monsters'],
      [
        3,
        'Ancient Inscriptions',
        '8% increased effect of Explicit Modifiers on Tablets for each type of Tablet affecting Map area'
      ],
      [
        4,
        'Patient Battue',
        '5% chance 3 additional Rare Monsters are replaced by a random Map Boss'
      ],
      [1, 'Stitch the Flesh', 'Your Maps have an additional Revival, up to 6'],
      [
        1,
        'Evolutionary Pressure',
        '1% increased Rarity of Items Dropped by Monsters per Explicit Modifier on the Map'
      ],
      [
        2,
        'Improved Calibration',
        'Waystones have 25% more effect of Prefix Modifiers or 25% more effect of Suffix Modifiers when opening Maps'
      ],
      [2, 'Disengaged Safeties', 'Map Areas are Irradiated'],
      [1, 'In The Wrong Hands', 'Powerful Map Bosses drop an additional unique item'],
      [
        3,
        'Partial Translations',
        'Randomly gain between 0 and 40% increased effect of Explicit Modifiers on Tablets'
      ],
      [3, 'Long Days', '20% more chance of Random Extra Content'],
      [4, 'Keen Appraisal', '50% increased Exceptional Items found']
    ])
    const texts = all.flatMap(({ name, effects }) => [name, ...effects.en, ...effects.pt])
    expect(texts.filter(({ safe }) => safe !== true)).toEqual([])
  })

  it('points at another row when one of the same is taken, and goes on when the game refuses', () => {
    expect(nextOf([])).toEqual(['Mighty Prey', undefined, false])
    expect(nextOf([101])).toEqual(['Breeding Season', 'Ancient Inscriptions', false])
    expect(nextOf([101], { 102: REFUSED })).toEqual(['Ancient Inscriptions', undefined, true])
    expect(nextOf([101, 102, 108, 110])).toEqual([undefined, undefined, undefined])
  })

  it('puts the extra life later for who hardly dies', () => {
    expect(nextOf([], {}, doryani)[0]).toBe('Stitch the Flesh')
    expect(nextOf([], { doryani: STRONG }, doryani)[0]).toBe('Evolutionary Pressure')
    expect(nextOf([203, 204], { doryani: STRONG }, doryani)[0]).toBe('Stitch the Flesh')
  })
})
