// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ImproveState } from '../../../../shared/poe2/improve'
import { useCopiedItem } from '../copied-item/copied-item-store'
import { updatePreferences } from '../preferences/preferences-store'
import { FoundSteps } from './FoundSteps'
import { isImproveOpen } from './improve-store'

vi.mock('../atlas/ask-ai', () => ({ useAiCanAnswer: () => false }))

const READY: ImproveState & { status: 'ready' } = {
  status: 'ready',
  stopped: false,
  steps: [{ kind: 'point', point: 7, to: null }],
  about: {
    of: 'person',
    lent: false,
    level: 57,
    unknownDamage: null,
    skill: '',
    unsure: [],
    lacks: false,
    missed: false
  }
}

beforeEach(() => {
  cleanup()
  window.api = {
    fs: { writeFile: async () => {} },
    app: {},
    poe2Engine: { getTreeData: async () => null }
  } as never
  updatePreferences({ language: 'pt', setupDone: true, character: 'build' })
})

it('without a search going on it offers one, and never says it is looking', () => {
  render(<FoundSteps state={{ status: 'none' }} menu={null} />)
  expect(screen.queryByText('Olhando a build')).toBeNull()
  screen.getByRole('button', { name: 'Procurar' })
})

it('a list of another level says so and asks to look again, also when it found nothing', () => {
  const { rerender } = render(<FoundSteps state={READY} menu={null} />)
  expect(screen.queryByText(/Lista de antes/)).toBeNull()

  rerender(<FoundSteps state={{ ...READY, levelNow: 59 }} menu={null} />)
  screen.getByText('Lista de antes: é do nível 57, e você está no 59.')
  expect(screen.getAllByRole('button', { name: 'Procurar de novo' })).toHaveLength(1)

  rerender(<FoundSteps state={{ ...READY, steps: [], levelNow: 59 }} menu={null} />)
  expect(screen.queryByText('Está tudo certo')).toBeNull()
  screen.getByText('Lista de antes: é do nível 57, e você está no 59.')
})

describe('the pieces the app does not know', () => {
  const steps = [{ kind: 'copy', slots: ['Boots', 'Ring 2'] }] as const
  const about = { ...READY.about, withoutPieces: true } as const
  const show = (on: boolean): void => {
    useCopiedItem.setState({ state: { on } as never })
    render(<FoundSteps state={{ ...READY, about, steps }} menu={null} />)
  }

  it('names them, and what the person wears nowhere is said to be empty', () => {
    const sayBare = vi.fn(async () => ({}))
    window.api.poe2Live = { sayBare } as never
    show(true)
    screen.getByText('Botas')
    expect(screen.queryByRole('button', { name: 'Ligar' })).toBeNull()
    screen.getByRole('button', { name: 'Está vazio: Botas' }).click()
    screen.getByRole('button', { name: 'O resto está vazio' }).click()
    expect(sayBare.mock.calls).toEqual([
      [['Boots'], null],
      [['Boots', 'Ring 2'], null]
    ])
  })

  it('once the last one is known, invites to look again without leaving the screen', () => {
    const state: ImproveState = { status: 'changed', knowsPieces: true }
    expect(isImproveOpen({ state, isOpen: null })).toBe(true)
    render(<FoundSteps state={state} menu={null} />)
    screen.getByText('Procure de novo para ver os seus números.')
    screen.getByRole('button', { name: 'Procurar de novo' })
  })

  it('with Ctrl+C off, says so and turns it on right there', async () => {
    const setOn = vi.fn(async () => ({ on: true }))
    window.api.poe2CopiedItem = { setOn } as never
    show(false)
    screen.getByText('Ctrl+C num item ainda está desligado')
    screen.getByRole('button', { name: 'Ligar' }).click()
    await vi.waitFor(() => expect(screen.queryByRole('button', { name: 'Ligar' })).toBeNull())
    expect(setOn).toHaveBeenCalledWith(true)
  })
})
