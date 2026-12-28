// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import {
  LIVE_OFF,
  NO_PIECES,
  type OwnPieces,
  type OwnPlace,
  type WornPiece
} from '../../../../shared/poe2/live'
import type { Poe2Build } from '../../../../shared/poe2/build'
import bigBuild from '../build/big-planner-build.fixture-data.json'
import { useBuild } from '../build/current-build'
import { updatePreferences } from '../preferences/preferences-store'
import { useLive } from './live-store'
import { useOwnPieces } from './own-pieces-store'
import { WeaponSetNotice } from './WeaponSetNotice'

const BIG = bigBuild as unknown as Poe2Build
const asked = (base: string) => ({ ...Object.values(BIG.sets.items[0]!.slots)[0]!, base })
const slots = { 'Weapon 1': asked('Cinquedea'), 'Weapon 1 Swap': asked('Sinister Quarterstaff') }
const MONK: Poe2Build = {
  ...BIG,
  sets: { ...BIG.sets, items: BIG.sets.items.map((set) => ({ ...set, slots })) }
}
const STAFF = {
  slot: 'Weapon 1',
  name: 'Storm Branch',
  base: 'Sinister Quarterstaff',
  kind: 'quarterstaff',
  rarity: 'rare',
  text: 'the staff'
} as const
const STAFF_IN_FIRST: OwnPieces = { ...NO_PIECES, worn: [STAFF] }
const STAFF_DISPLACED: OwnPieces = {
  ...NO_PIECES,
  worn: [{ ...STAFF, name: 'Gloom Fang', base: 'Cinquedea', kind: 'dagger', text: 'the dagger' }],
  displaced: [STAFF]
}

let kept: OwnPieces
const rightPlace = vi.fn(async (piece: WornPiece, to: OwnPlace) => {
  kept = {
    ...kept,
    worn: kept.worn.map((one) => (one.slot === piece.slot ? { ...one, slot: to as never } : one))
  }
  useOwnPieces.setState({ pieces: kept })
  return kept
})
const wear = vi.fn(async (_pieces: readonly WornPiece[]) => kept)
const show = (pieces: OwnPieces): void => {
  kept = pieces
  useOwnPieces.setState({ pieces })
  render(<WeaponSetNotice />)
}
const press = (name: string): void => void fireEvent.click(screen.getByRole('button', { name }))
const title = (): string | null => screen.queryByRole('heading')?.textContent ?? null
const again = (): void => {
  cleanup()
  render(<WeaponSetNotice />)
}

beforeEach(() => {
  cleanup()
  localStorage.clear()
  vi.clearAllMocks()
  Object.assign(window, { api: { poe2Live: { rightPlace, wear } } })
  updatePreferences({ language: 'pt', character: 'build' })
  useLive.setState({ state: LIVE_OFF })
  useBuild.setState({ build: MONK })
})

it('moves the sure one alone, and never again once taken back', async () => {
  show(STAFF_IN_FIRST)
  await waitFor(() => expect(title()).toBe('Storm Branch foi para o Conjunto 2'))
  expect(rightPlace.mock.calls[0]).toEqual([
    { slot: 'Weapon 1', text: STAFF_IN_FIRST.worn[0]!.text },
    'Weapon 1 Swap',
    null,
    true
  ])
  press('Desfazer')
  await waitFor(() => expect(title()).toBeNull())
  expect(kept.worn[0]!.slot).toBe('Weapon 1')
  again()
  await act(async () => {})
  expect(rightPlace).toHaveBeenCalledTimes(2)
  expect(title()).toBeNull()
})

it('asks about the one in doubt, once, and touches nothing before the answer', async () => {
  show(STAFF_DISPLACED)
  expect(title()).toBe('Storm Branch é do Conjunto 2?')
  expect(rightPlace).not.toHaveBeenCalled()
  press('Não uso')
  expect(title()).toBeNull()
  again()
  expect(title()).toBeNull()
  expect(wear).not.toHaveBeenCalled()
})

it('puts it there in one press', async () => {
  show(STAFF_DISPLACED)
  press('Pôr lá')
  const { text } = STAFF_DISPLACED.displaced![0]!
  await waitFor(() => expect(wear.mock.calls[0]?.[0]).toEqual([{ slot: 'Weapon 1 Swap', text }]))
  await waitFor(() => expect(title()).toBeNull())
})

it('moves nothing while it is not known whose the pieces are', async () => {
  show({ ...STAFF_IN_FIRST, whose: 'unsure' })
  await act(async () => {})
  expect(rightPlace).not.toHaveBeenCalled()
})
