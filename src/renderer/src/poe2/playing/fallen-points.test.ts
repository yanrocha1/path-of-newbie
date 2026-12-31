import { expect, it } from 'vitest'
import type { OwnPieces } from '../../../../shared/poe2/live'
import type { CheckNotice } from '../check-up/check-notice'
import { textsIn } from '../i18n/texts'
import { buildWeakPoints, isAllKnown, ownWeakPoints, type Measured } from './fallen-points'
import { pretendStats } from './pretend-build.fixture-data'

const texts = textsIn('pt')

const own = (
  progress: Measured['progress'],
  [fire, cold, lightning, chaos]: readonly (number | null)[],
  life = 600,
  energyShield = 0
): Measured => {
  const stats = pretendStats({ spec: 1 })
  const at = (value: number | null = null) => ({ value, overCap: 0, max: 75 })
  return {
    status: 'calculated',
    stats: {
      ...stats,
      resources: { ...stats.resources, life, energyShield },
      resistances: { fire: at(fire), cold: at(cold), lightning: at(lightning), chaos: at(chaos) }
    },
    ownPieces: 11,
    unread: [],
    withoutAscendancy: false,
    progress
  }
}
const aim = { level: 30, life: 600, shield: 0 }
const keys = (...of: Parameters<typeof ownWeakPoints> extends [unknown, ...infer R] ? R : never) =>
  ownWeakPoints(texts, ...of).map(({ key }) => key)

it('says at most two weak points, the resistances first', () => {
  const points = ownWeakPoints(texts, own('start', [-8, 30, 0, -12], 300), 30, aim)
  expect(points.map(({ title, why }) => `${title} | ${why}`)).toEqual([
    'Resistência a dano de fogo abaixo de zero | Fogo -8% de 75%',
    'Vida baixa para o nível 30 | Você tem 300, a build tem 600'
  ])
})

it('asks for the limit only after the campaign, and says nothing of what no number tells', () => {
  expect(keys(own('start', [10, 10, 10, 0]), 30, aim)).toEqual([])
  expect(keys(own('end', [75, 74, 75, 0]), 80, null)).toEqual(['resistances'])
  expect(keys(own('unknown', [null, null, null, null]), 30, aim)).toEqual([])
})

it('calls the life low only beside a build of about that level, and never for who lives by the shield', () => {
  const fine = [75, 75, 75, 0]
  expect(keys(own('start', fine, 449), 30, aim)).toEqual(['life'])
  expect(keys(own('start', fine, 451), 30, aim)).toEqual([])
  expect(keys(own('start', fine, 300), 34, aim)).toEqual([])
  expect(keys(own('start', fine, 300), 30, null)).toEqual([])
  expect(keys(own('start', fine, 300, 400), 30, aim)).toEqual([])
})

it('goes by the pieces only when the app knows every one of them', () => {
  const slots = ['Helmet', 'Body Armour', 'Gloves', 'Boots', 'Belt', 'Amulet', 'Ring 1', 'Ring 2']
  const wearing = (of: readonly string[]) =>
    ({ worn: of.map((slot) => ({ slot })) }) as unknown as OwnPieces
  const measured = own('start', [0, 0, 0, 0])
  expect(isAllKnown(measured, wearing(slots))).toBe(true)
  expect(isAllKnown(measured, wearing(slots.slice(1)))).toBe(false)
  expect(isAllKnown({ ...measured, unread: ['Belt'] }, wearing(slots))).toBe(false)
})

it('keeps of the check-up of the build only what protects', () => {
  const notice = (key: string, basis = 'numbers') =>
    ({ key, basis, icon: 'shield', title: key, why: key }) as unknown as CheckNotice
  expect(
    buildWeakPoints([
      notice('gems'),
      notice('resistances', 'advice'),
      notice('chaos'),
      notice('freeze'),
      notice('charms')
    ]).map(({ key }) => key)
  ).toEqual(['chaos', 'freeze'])
})

it('misses no chaos resistance of who takes no chaos damage', () => {
  const measured = own('end', [75, 75, 75, -56], 1, 3120)
  expect(keys(measured, 80, null)).toEqual(['chaos'])
  const immune = { ...measured, stats: { ...measured.stats, chaosImmune: true } }
  expect(keys(immune, 80, null)).toEqual([])
})
