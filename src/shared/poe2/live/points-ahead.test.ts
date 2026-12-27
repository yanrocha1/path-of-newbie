import { describe, expect, it } from 'vitest'
import type { Poe2CompactTree, Poe2TreeNodeKind } from '../tree'
import { pointsAhead, type PathStage, type PointsAhead } from './points-ahead'

/**
 * An invented tree. Lines are written at one end only, as the real data may do.
 *
 *   1 start ─ 10 ─ 11 ─ [12] ─ 13 ─ 14 ─ [15]
 *               │         └─ 30 ─ [31]
 *               └─ 20 ─ 21 ─ [22]
 *   2 another class ─ 40       1 ─ 5 ascendancy start ─ 50 ─ [51]
 */
function madeUpTree(): Poe2CompactTree {
  const nodes: Record<string, Poe2CompactTree['nodes'][string]> = {}
  const add = (
    id: number,
    kind: Poe2TreeNodeKind,
    edges: readonly number[],
    ascendancy?: string
  ): void => {
    nodes[String(id)] = {
      id,
      x: id * 10,
      y: 0,
      kind,
      name: `Point ${id}`,
      stats: [],
      edges,
      ...(ascendancy ? { ascendancy } : {})
    }
  }
  add(1, 'class-start', [10, 5])
  add(2, 'class-start', [40])
  add(5, 'ascendancy-start', [50], 'Invented')
  add(10, 'small', [11, 20])
  add(11, 'small', [12])
  add(12, 'notable', [13, 30])
  add(13, 'small', [14])
  add(14, 'small', [15])
  add(15, 'keystone', [])
  add(20, 'small', [21])
  add(21, 'small', [22])
  add(22, 'notable', [])
  add(30, 'small', [31])
  add(31, 'jewel', [])
  add(40, 'small', [])
  add(50, 'small', [51], 'Invented')
  add(51, 'notable', [], 'Invented')
  return {
    schemaVersion: 1,
    version: 'invented',
    source: 'invented',
    bounds: { minX: 0, minY: 0, maxX: 0, maxY: 0 },
    nodes
  }
}

const TREE = madeUpTree()
const EARLY: PathStage = { level: 5, points: [1, 10, 11, 12] }
const MIDDLE: PathStage = { level: 8, points: [1, 10, 11, 12, 30, 31] }
/** Drops the jewel's branch for the keystone. */
const LAST: PathStage = { level: 20, points: [1, 10, 11, 12, 13, 14, 15, 5, 50, 51] }
const STAGES = [EARLY, MIDDLE, LAST]

const ahead = (
  level: number | null,
  taken: readonly number[] | null,
  stages: readonly PathStage[] = STAGES
): PointsAhead => pointsAhead({ tree: TREE, stages, level, taken })
const ids = ({ next }: PointsAhead): number[] => next.map(({ id }) => id)

describe('the points to take next', () => {
  it('moves on by one point for each level while nobody says what was taken', () => {
    const three = ahead(3, null)
    expect(three).toMatchObject({ estimated: true, stage: 0, taken: [10, 11] })
    expect(ids(three)).toEqual([12, 30, 31, 13, 14, 15])
    expect(ahead(4, null).taken).toEqual([10, 11, 12])
    // In a stage already, only the levels after it count.
    expect(ahead(6, null)).toMatchObject({ stage: 0, nextStage: 1, taken: [10, 11, 12, 30] })
  })

  it('goes past two points taken at once, in any order', () => {
    expect(ids(ahead(5, [10]))).toEqual([11, 12, 30, 31, 13, 14, 15])
    expect(ids(ahead(5, [10, 12, 11]))).toEqual([30, 31, 13, 14, 15])
  })

  it('asks first for the point that a respec took from the middle of the way', () => {
    const cut = ahead(20, [10, 12, 13, 14, 15])
    expect(cut).toMatchObject({ estimated: false, stage: 2, offPath: [], giveBack: [] })
    expect(ids(cut)).toEqual([11])
    // Everything given back: the way begins again, in the stage of the level.
    expect(ids(ahead(20, []))).toEqual([10, 11, 12, 13, 14, 15])
  })

  it('tells of a point off the way and goes on from the nearest place', () => {
    const strayed = ahead(5, [10, 20])
    expect(strayed.offPath).toEqual([20])
    expect(ids(strayed).slice(0, 2)).toEqual([11, 12])
    // Another way in: what was taken outside also brings the build's own points near.
    const tree = {
      ...TREE,
      nodes: { ...TREE.nodes, '20': { ...TREE.nodes['20']!, edges: [21, 14] } }
    }
    const near = pointsAhead({ tree, stages: [LAST], level: 20, taken: [10, 20] })
    expect(near.next.map(({ id }) => id)).toEqual([11, 12, 14, 15, 13])
  })

  it('changes stage with the level or with the last point, and says what to give back', () => {
    // The level has not come yet, but the stage is whole.
    expect(ahead(6, [10, 11, 12, 30, 31])).toMatchObject({ stage: 1, nextStage: 2 })
    const late = ahead(20, [10, 11, 12, 30, 31])
    expect(late).toMatchObject({ stage: 2, nextStage: 2, giveBack: [30, 31], offPath: [] })
    expect(ids(late)).toEqual([13, 14, 15])
    // The ascendancy's points are nobody's to mark here, and do not hold the stage back.
    expect(ahead(6, [10, 11, 12, 13, 14, 15])).toMatchObject({ stage: 2, next: [] })
    // The level alone skips what only the earlier stage wanted.
    expect(ids(ahead(20, [10, 11, 12]))).toEqual([13, 14, 15])
  })

  it('follows a build without stages from the first point to the last', () => {
    const only = [{ level: 90, points: [15, 14, 13, 12, 11, 10, 1, 22, 21, 20] }]
    expect(ids(ahead(1, null, only))).toEqual([10, 11, 12, 20, 21, 22, 13, 14, 15])
    expect(ahead(4, null, only).taken).toEqual([10, 11, 12])
    // The file's own character already has all of it.
    expect(ahead(90, null, only)).toMatchObject({ next: [], stage: 0 })
    expect(ahead(null, null, only)).toMatchObject({ taken: [], estimated: true })
    expect(ahead(9, null, [])).toMatchObject({ next: [], taken: [], stage: 0 })
  })

  it('keeps the ascendancy apart, for its points do not come with the level', () => {
    const { ascendancy, next } = ahead(20, [10, 11, 12, 50])
    expect(ascendancy).toEqual([{ id: 51, stage: 2 }])
    expect(next.some(({ id }) => id === 51)).toBe(false)
  })

  it('leaves out what the tree does not know, and never forgets a loose point', () => {
    const loose = ahead(5, [10, 999], [{ level: 5, points: [10, 11, 40, 999] }])
    expect(loose.offPath).toEqual([])
    expect(ids(loose)).toEqual([11, 40])
  })
})
