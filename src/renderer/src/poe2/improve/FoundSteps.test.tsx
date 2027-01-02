// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import { cleanup, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MOST_IMPROVE_STEPS, type ImproveState } from '../../../../shared/poe2/improve'
import { NO_PIECES } from '../../../../shared/poe2/live'
import { useCopiedItem } from '../copied-item/copied-item-store'
import { updatePreferences } from '../preferences/preferences-store'
import { useOwnPieces } from '../live/own-pieces-store'
import { FoundSteps } from './FoundSteps'
import { isImproveOpen } from './improve-store'
import { REPORTS, SOCKETS, WORN_PIECES } from './worn-board.fixture-data'
import { useLive } from '../live/live-store'

vi.mock('../atlas/ask-ai', () => ({ useAiCanAnswer: () => false }))

const TREE = JSON.parse(readFileSync('resources/poe2-trees/1_0.json', 'utf8'))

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
    poe2Engine: { getTreeData: async () => TREE }
  } as never
  useCopiedItem.setState({ state: { on: true } as never })
  useOwnPieces.setState({ pieces: NO_PIECES })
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

  it('names them, and what the person wears nowhere is said to be empty', async () => {
    const sayBare = vi.fn(async () => ({}))
    window.api.poe2Live = { sayBare } as never
    show(true)
    screen.getByRole('button', { name: /^1 Copie/ }).click()
    await screen.findByText('O que falta copiar')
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

describe('the whole equipment', () => {
  const placesOf = (): readonly (string | undefined)[] =>
    screen
      .getAllByRole('button')
      .filter((one) => one.classList.contains('wn-cell'))
      .map((one) => one.dataset.place)
  const LOOKING: ImproveState = {
    status: 'working',
    stage: 'broken',
    since: 0,
    steps: [],
    about: null
  }

  it('is all there from the start, and every step has its place before it comes', () => {
    useOwnPieces.setState({ pieces: WORN_PIECES })
    const { rerender } = render(<FoundSteps state={LOOKING} menu={null} />)
    const before = placesOf()
    const rows = (): number => screen.getByRole('list', { name: /Os passos/ }).children.length
    expect(before).toEqual(expect.arrayContaining(['Weapon 1', 'Weapon 1 Swap', 'Belt', 'Charm 3']))
    expect(rows()).toBe(MOST_IMPROVE_STEPS)
    rerender(<FoundSteps state={{ ...LOOKING, steps: READY.steps, pieces: REPORTS }} menu={null} />)
    expect(placesOf()).toEqual(before)
    expect(rows()).toBe(MOST_IMPROVE_STEPS)
  })

  it('tells the two sets of weapons apart by name', () => {
    render(<FoundSteps state={READY} menu={null} />)
    expect(screen.getAllByRole('button', { name: /^Arma\./ })).toHaveLength(1)
    screen.getByRole('button', { name: /^Arma, Conjunto 2\./ })
  })

  it('jewels it was never told of are one notice, and no step', async () => {
    useLive.setState({
      state: { character: { name: 'Nobody', taken: SOCKETS } } as never
    })
    render(<FoundSteps state={{ ...READY, steps: [] }} menu={null} />)
    expect(await screen.findAllByText(/não sabe quais joias você usa/)).toHaveLength(1)
    expect(screen.getByRole('list', { name: /Os passos/ }).textContent).not.toMatch(/joia/i)
  })

  it('who copied nothing reads what to do, and not what is wrong with them', () => {
    const { rerender } = render(<FoundSteps state={{ status: 'none' }} menu={null} />)
    screen.getByRole('heading', { name: 'Mostre as suas peças' })
    screen.getByText(/aperte Ctrl\+C duas vezes/)
    // A search that did not work still says why.
    rerender(<FoundSteps state={{ status: 'failed', reason: 'engine-error' }} menu={null} />)
    expect(screen.queryByRole('heading', { name: 'Mostre as suas peças' })).toBeNull()
  })
})
