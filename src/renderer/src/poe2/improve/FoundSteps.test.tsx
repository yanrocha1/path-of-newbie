// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import type { ImproveState } from '../../../../shared/poe2/improve'
import { updatePreferences } from '../preferences/preferences-store'
import { FoundSteps } from './FoundSteps'

vi.mock('../atlas/ask-ai', () => ({ useAiCanAnswer: () => false }))

const READY: ImproveState = {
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

it('says it does not know what is worn there, and never that the place is empty', () => {
  const buy = { slot: 'Body Armour', wishes: [], search: {} as never }
  const steps = [{ kind: 'empty', slot: 'Body Armour', unseen: true, buy }] as const
  render(<FoundSteps state={{ ...READY, steps }} menu={null} />)
  screen.getByText(/O app não sabe o que você usa aí/)
  expect(screen.queryByText(/vazio/)).toBeNull()
})
