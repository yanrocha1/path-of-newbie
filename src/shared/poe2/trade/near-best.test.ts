import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { closerLook } from './closer-look'
import { linesOfItem } from './copied-lines'
import type { CopiedWorth } from './copied-worth'
import { defenceShare, shareOf } from './defence-share'
import {
  chosenFrom,
  MEASURED,
  provenIn,
  seenOf,
  SPLITS,
  sumsOf,
  widened
} from './defence-share-measure.test-support'
import { besideItsBest, NEAR_BEST } from './near-best'

const REAL: Record<string, { readonly texto: string }> = JSON.parse(
  readFileSync(join(import.meta.dirname, 'real-prices/four-pieces.json'), 'utf8')
)
const real = (name: string) => linesOfItem(REAL[name]!.texto)!
const inExalted = (coin: string): number | null =>
  ({ divine: 350, chaos: 18, exalted: 1 })[coin] ?? null

type Range = Extract<CopiedWorth, { is: 'range' }>
const range = (over: Partial<Range> = {}): Range => ({
  is: 'range',
  low: 5,
  high: 7,
  currency: 'chaos',
  also: [{ low: 90, high: 126, currency: 'exalted' }],
  sale: { quick: 5, patient: 7 },
  sellers: 10,
  total: 300,
  trust: 'high',
  why: 'many-near',
  at: 0,
  league: 'L',
  search: {
    status: { option: 'securable' },
    stats: [],
    filters: { type_filters: { filters: {} } }
  },
  ...over
})
const piece = (itemClass: string, base: string, shows: string, mods: string, more = '') =>
  linesOfItem(
    `Item Class: ${itemClass}\nRarity: Rare\nPretend Name\n${base}\n--------\nQuality: +20% (augmented)\n${shows}\n--------\nItem Level: 82\n--------\n${mods}\n${more}`
  )!

describe('how much of the most its type can have', () => {
  it('of the real pieces, near the most even for one with 26 of quality', () => {
    expect(defenceShare(real('Grim Mantle'))).toMatchObject({ kind: 'body', percent: 96 })
    expect(defenceShare(real('Skull Cowl'))).toMatchObject({ kind: 'helmet', percent: 94 })
    // Beside the best with 35% of speed, and not the best without any.
    expect(defenceShare(real('Pain Tread'))).toMatchObject({
      kind: 'boots',
      percent: 98,
      ofAll: 83,
      isTaken: true
    })
    expect(defenceShare(real('Maelström Sever'))).toBeNull()
  })

  it('takes a line from the best for Spirit, and quality out of the comparison', () => {
    const robe = (quality: number, es: number) =>
      linesOfItem(
        `Item Class: Body Armours\nRarity: Rare\nPretend Name\nVile Robe\n--------\nQuality: +${quality}%\nEnergy Shield: ${es}\n--------\nItem Level: 82\n--------\n+50 to Spirit`
      )!
    expect(defenceShare(robe(20, 720))).toMatchObject({ percent: 89, ofAll: 69, isTaken: true })
    expect(defenceShare(robe(0, 600))).toMatchObject({ percent: 89, ofAll: 69 })
  })

  it('counts each defence of a mixed piece as much as the other', () => {
    expect(shareOf('helmet', { ar: 484, ev: 0, es: 135 }, [])).toMatchObject({
      of: ['ar', 'es'],
      percent: 50
    })
    expect(shareOf('body', { ar: 1708, ev: 0, es: 0 }, [])).toMatchObject({ percent: 50 })
  })

  it('says nothing of the type of a base with a rune that gives all three', () => {
    const odd = piece(
      'Helmets',
      'Kamasan Tiara',
      'Armour: 80\nEvasion Rating: 80\nEnergy Shield: 480',
      '+30 to Armour (rune)\n+30 to Evasion Rating (rune)\n+10 to maximum Energy Shield (rune)'
    )
    expect(defenceShare(odd)).toBeNull()
  })
})

describe('the percent from which a divine is asked', () => {
  it('is chosen on the ads of some days, and holds on those of others', () => {
    const proofs = MEASURED.flatMap((kind) =>
      NEAR_BEST[kind].map(({ percent, divines }, at) => {
        const { chosen, proven } = SPLITS[at]!
        expect(chosen.some((day) => proven.some((other) => other === day))).toBe(false)
        expect(chosenFrom(seenOf(kind, chosen), divines)).toBe(percent)
        return { kind, divines, ...provenIn(kind, at, proven) }
      })
    )
    expect(proofs).toEqual([
      { kind: 'body', divines: 1, of: 6, in: 6 },
      { kind: 'body', divines: 10, of: 36, in: 36 },
      { kind: 'helmet', divines: 1, of: 6, in: 4 },
      { kind: 'helmet', divines: 2, of: 10, in: 10 },
      { kind: 'gloves', divines: 1, of: 4, in: 4 },
      { kind: 'boots', divines: 1, of: 7, in: 7 },
      { kind: 'boots', divines: 2, of: 9, in: 9 }
    ])
  })

  it('opens the low values of a search that came too wide, and none of the right ones', () => {
    const { closedLow, closedRight } = widened([25, 27], 0)
    expect(closedLow.after).toBeLessThan(closedLow.before - 20)
    expect(closedRight.after).toBe(closedRight.before)
  })

  it('comes from sums that the real ads show too', () => {
    const misses = MEASURED.flatMap(sumsOf)
    expect(misses.length).toBeGreaterThan(380)
    expect(misses.filter((miss) => miss > 0.01).length).toBeLessThanOrEqual(3)
  })
})

describe('a value beside how good the piece is', () => {
  const low = range()

  it('is no longer closed when too low, and no number goes up', () => {
    const said = besideItsBest(low, real('Skull Cowl'), inExalted)
    expect(said).toMatchObject({
      low: 5,
      high: 5,
      also: [{ low: 90, high: 90, currency: 'exalted' }],
      atLeast: true,
      trust: 'low',
      why: 'near-best'
    })
    expect(said).not.toHaveProperty('sale')
    const stale = besideItsBest(range({ atMost: true, glut: true }), real('Skull Cowl'), inExalted)
    expect(stale).not.toHaveProperty('atMost')
    expect(stale).not.toHaveProperty('glut')
  })

  it('stays as it is when it is enough, already from there up, or nothing tells it is low', () => {
    const cowl = real('Skull Cowl')
    for (const one of [
      range({ low: 3, high: 3.6, currency: 'divine' }),
      range({ atLeast: true, high: 5, trust: 'low', why: 'spread' })
    ]) {
      expect(besideItsBest(one, cowl, inExalted)).toBe(one)
    }
    expect(besideItsBest(low, cowl, () => null)).toBe(low)
    expect(besideItsBest(low, cowl, inExalted, 'Another League')).toBe(low)
    expect(besideItsBest(low, { ...cowl, mirrored: true }, inExalted)).toBe(low)
  })

  it('stays for every piece without ads that prove it', () => {
    for (const one of [
      piece('Helmets', 'Imperial Greathelm', 'Armour: 1850', '100% increased Armour'),
      piece('Helmets', 'Cryptic Crown', 'Armour: 960\nEnergy Shield: 268', '+34 to Strength'),
      piece('Helmets', 'Ancestral Tiara', 'Energy Shield: 420', '+34 to Intelligence'),
      piece('Boots', 'Sekhema Sandals', 'Energy Shield: 370', '25% increased Movement Speed'),
      piece('Boots', 'Sekhema Sandals', 'Energy Shield: 440', '+34 to Intelligence'),
      piece('Body Armours', 'Vile Robe', 'Energy Shield: 780', '+50 to Spirit')
    ]) {
      expect(besideItsBest(low, one, inExalted)).toBe(low)
    }
  })

  it('has to be higher the nearer the piece is to its best', () => {
    const tiara = (es: number) =>
      piece('Helmets', 'Ancestral Tiara', `Energy Shield: ${es}`, '+34 to Intelligence')
    const two = range({ low: 1, high: 1.2, currency: 'divine' })
    expect(besideItsBest(two, tiara(440), inExalted)).toBe(two)
    expect(besideItsBest(two, tiara(520), inExalted)).toMatchObject({ low: 1, atLeast: true })
  })

  it('looked at closer only begins higher', () => {
    const near = { trust: 'low', why: 'near-best', atLeast: true } as const
    const first = range({ ...near, high: 5 })
    const more = closerLook(first, range({ ...near, low: 8, high: 8 }), 'tighter', inExalted)
    expect(more).toMatchObject({ low: 8, high: 8, why: 'near-best', atLeast: true })
    const less = closerLook(first, range({ ...near, low: 3, high: 3 }), 'tighter', inExalted)
    expect(less).toMatchObject({ low: 5, high: 5, atLeast: true })
  })
})
