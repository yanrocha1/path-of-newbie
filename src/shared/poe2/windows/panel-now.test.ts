import { describe, expect, it } from 'vitest'
import type { LevelingPlan, LevelingStep } from '../leveling'
import type { GlanceSnapshot } from './glance'
import { mustNotMiss, nowOf, tabsOf } from './panel-now'
import {
  MOST_ATLAS_POINTS,
  readPanelReport,
  type PanelReport,
  type PanelStep
} from './panel-report'

const step = (id: string, isDone = false): PanelStep => ({
  id,
  name: id,
  note: null,
  level: null,
  did: 'Done',
  isDone,
  look: { kind: 'bonus' }
})
const ATLAS: NonNullable<PanelReport['atlas']> = {
  name: 'Atlas point',
  line: null,
  next: 1,
  left: 3,
  language: 'en',
  points: [
    { id: 1, x: 0, y: 0, point: 'small', name: 'One', stats: [], edges: [], icon: 'atlas/one' }
  ],
  placed: [],
  ahead: [{ id: 1, n: 1 }]
}
const CAMPAIGN: PanelReport = {
  isEndgame: false,
  asksCampaign: false,
  hasPoint: false,
  must: null,
  step: null,
  act: null,
  atlas: null,
  better: null,
  soon: { level: 21, names: ['Fireball'] }
}
const saying = (panel: Partial<PanelReport> | null, next: object | null = null): GlanceSnapshot =>
  ({
    playing: {
      example: false,
      next,
      tree: { ahead: next ? [1] : [], estimated: false }
    },
    panel: panel && { ...CAMPAIGN, ...panel }
  }) as unknown as GlanceSnapshot
const NEXT = { name: 'Breath of Fire', stats: [] }

describe('the one big thing', () => {
  it('is the point to spend before all else, and still says what cannot be left behind', () => {
    const all = { hasPoint: true, must: step('spirit'), step: step('next') }
    expect(nowOf(saying(all, NEXT))).toMatchObject({
      is: 'point',
      next: { name: 'Breath of Fire' },
      also: { is: 'campaign', step: { id: 'spirit' } }
    })
  })

  it('is the point of the tree in the endgame too, with the one of the Atlas under it', () => {
    const endgame = { isEndgame: true, hasPoint: true, atlas: ATLAS, must: step('spirit') }
    expect(nowOf(saying(endgame, NEXT))).toMatchObject({
      is: 'point',
      next: { name: 'Breath of Fire' },
      also: { is: 'atlas', atlas: { name: 'Atlas point' } }
    })
    expect(nowOf(saying({ ...endgame, atlas: null }, NEXT))).toMatchObject({ also: null })
    expect(nowOf(saying({ ...endgame, isEndgame: false, must: null }, NEXT))).toMatchObject({
      also: null
    })
    expect(nowOf(saying({ ...endgame, hasPoint: false }, NEXT))).toMatchObject({ is: 'atlas' })
  })

  it('is the next point of the Atlas for who has no build in the maps, and still invites to bring it', () => {
    const maps = { ...saying({ isEndgame: true, atlas: ATLAS }), playing: null }
    expect(nowOf(maps)).toMatchObject({ is: 'atlas', atlas: { next: 1 }, lacksBuild: true })
    const pretend = { ...maps, playing: { example: true, tree: {} } } as never
    expect(nowOf(pretend)).toMatchObject({ is: 'atlas', lacksBuild: true })
    expect(nowOf(saying({ isEndgame: true, atlas: ATLAS }))).toMatchObject({ lacksBuild: false })
    expect(nowOf({ ...maps, panel: { ...CAMPAIGN, atlas: null } })).toEqual({ is: 'no-build' })
  })

  it('is no point while the person has none to spend, though the tree knows the next', () => {
    expect(nowOf(saying({ step: step('next') }, NEXT))).toMatchObject({
      is: 'step',
      step: { id: 'next' }
    })
  })

  it('is what cannot be left behind before the next step, with what comes after it', () => {
    const steps = [step('first', true), step('spirit'), step('a', true), ...'bcde'].map((one) =>
      typeof one === 'string' ? step(one) : one
    )
    const now = nowOf(
      saying({
        must: step('spirit'),
        step: step('next'),
        act: { name: 'Act 2', now: 'next', steps }
      })
    )
    expect(now).toMatchObject({ is: 'must', step: { id: 'spirit' } })
    expect('after' in now && now.after.map(({ id }) => id)).toEqual(['b', 'c', 'd'])
  })

  it('is the Atlas and then the next improvement in the endgame, and never the campaign', () => {
    const better = { name: 'A new belt', line: null }
    const left = { isEndgame: true, must: step('spirit'), step: step('next'), better }
    expect(nowOf(saying({ ...left, atlas: ATLAS }))).toMatchObject({ is: 'atlas' })
    expect(nowOf(saying(left))).toEqual({ is: 'better', better })
  })

  it('is never nothing: it says what the next level brings', () => {
    expect(nowOf(saying({}))).toEqual({ is: 'rest', soon: { level: 21, names: ['Fireball'] } })
    expect(nowOf(saying({ atlas: ATLAS }))).toMatchObject({ is: 'rest' })
    expect(nowOf(saying(null))).toEqual({ is: 'rest', soon: null })
    expect(nowOf(null)).toEqual({ is: 'waiting' })
    expect(nowOf({ playing: null } as GlanceSnapshot)).toEqual({ is: 'no-build' })
  })

  it('asks who plays or how many points they have before it says there is nothing to do', () => {
    const asking = (tree: object): GlanceSnapshot =>
      ({
        playing: { example: false, next: null, tree: { ahead: [], estimated: true, ...tree } },
        panel: CAMPAIGN
      }) as unknown as GlanceSnapshot
    expect(nowOf(asking({ unseen: true }))).toEqual({ is: 'who' })
    expect(nowOf(asking({}))).toEqual({ is: 'how-many' })
  })
})

describe('the tabs', () => {
  const act = { name: 'Act 2', now: null, steps: [step('one')] }
  const ALL = { copies: true, some: true }

  it('has the campaign or the Atlas, and never both', () => {
    expect(tabsOf(saying({ act, atlas: ATLAS }), ALL)).toEqual(['now', 'tree', 'campaign', 'items'])
    expect(tabsOf(saying({ act, atlas: ATLAS, isEndgame: true }), ALL)).toEqual([
      'now',
      'tree',
      'atlas',
      'items'
    ])
  })

  it('leaves out the ones with nothing to show', () => {
    expect(tabsOf(saying({ isEndgame: true }), { copies: false, some: false })).toEqual([
      'now',
      'tree'
    ])
    expect(tabsOf(null, { copies: false, some: true })).toEqual(['now', 'items'])
  })
})

describe('what cannot be left behind', () => {
  const of = (kind: string, more: object = {}): LevelingStep =>
    ({ id: kind, kind, act: 2, level: 20, state: 'later', ...more }) as LevelingStep
  const plan = (steps: readonly LevelingStep[], next: string | null = null): LevelingPlan =>
    ({
      now: 2,
      level: 20,
      next,
      acts: [
        { id: 2, steps: steps.filter((one) => one.act === 2) },
        { id: 3, steps: steps.filter((one) => one.act === 3) }
      ]
    }) as unknown as LevelingPlan
  const idIn = (...of: Parameters<typeof plan>): string | undefined => mustNotMiss(plan(...of))?.id

  it('is a bonus they surely lack, then a gem, then a piece', () => {
    const [piece, gem, bonus] = [of('piece'), of('gem'), of('bonus', { state: 'now' })]
    expect(idIn([piece, gem, bonus], 'bonus')).toBe('bonus')
    expect(idIn([piece, gem])).toBe('gem')
    expect(idIn([piece])).toBe('piece')
  })

  it('warns of no bonus they may have', () => {
    expect(idIn([of('bonus')])).toBeUndefined()
  })

  it('warns of nothing done, still to come, long past or of another act', () => {
    expect(idIn([of('gem', { state: 'seen' })])).toBeUndefined()
    expect(idIn([of('gem', { level: 21 })])).toBeUndefined()
    expect(idIn([of('gem', { level: 16 })])).toBeUndefined()
    expect(idIn([of('gem', { act: 3 })])).toBeUndefined()
    expect(idIn([of('flask')], 'flask')).toBeUndefined()
  })
})

describe('what the window is told', () => {
  it('goes through field by field, and nothing else does', () => {
    const report = { ...CAMPAIGN, must: step('spirit'), isEndgame: true, atlas: ATLAS }
    const read = readPanelReport({
      ...report,
      secret: 'x',
      must: { ...report.must, where: 'a place' }
    })
    expect(read).toEqual(report)
  })

  it('draws no more of the Atlas than fits, and no drawing that is an address', () => {
    const many = Array.from({ length: 400 }, (_, id) => ({
      ...ATLAS.points[0],
      id: id + 1,
      icon: 'https://example.com/a.png'
    }))
    const read = readPanelReport({ ...CAMPAIGN, atlas: { ...ATLAS, points: many } })
    expect(read?.atlas?.points).toHaveLength(MOST_ATLAS_POINTS)
    expect(read?.atlas?.points[0]?.icon).toBeNull()
  })
})
