// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, expect, it } from 'vitest'
import type { CharacterShot } from '../../../../shared/poe2/live'
import { updatePreferences } from '../preferences/preferences-store'
import { BeforeAfter } from './BeforeAfter'

const shot = (at: number, level: number, numbers: CharacterShot['numbers']): CharacterShot => ({
  at,
  why: 'level',
  level,
  pieces: 2,
  numbers,
  damageOf: 'player'
})

beforeEach(() => {
  cleanup()
  window.api = { fs: { writeFile: async () => {} }, app: {} } as never
  updatePreferences({ language: 'pt', setupDone: true, character: 'build', nickname: '' })
})

const rows = (): (string | null)[][] =>
  [...document.querySelectorAll('tbody tr')].map((row) =>
    [...row.children].map(({ textContent }) => textContent)
  )

it('compares with right before the last change, or with the moment the person picks', () => {
  const shots = [
    shot(1, 10, { life: 100, chaos: -20 }),
    shot(2, 11, { life: 130, chaos: 5 }),
    shot(3, 12, { life: 120, chaos: 5 })
  ]
  render(<BeforeAfter build={{ name: 'Bruxa' } as never} shots={shots} onBack={() => {}} />)
  expect(rows()).toEqual([
    ['Vida', '130', '120', '−10'],
    ['Caos', '5%', '5%', '=']
  ])
  fireEvent.change(screen.getByRole('combobox'), { target: { value: '1' } })
  expect(rows()).toEqual([
    ['Vida', '100', '120', '+20'],
    ['Caos', '-20%', '5%', '+25%']
  ])
})
