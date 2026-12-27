// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { LIVE_OFF, NO_PIECES, type LiveState, type OwnPieces } from '../../../../shared/poe2/live'
import type { Poe2Build } from '../../../../shared/poe2/build'
import { useBuild } from '../build/current-build'
import { copiedCard } from '../copied-item/copied-item.fixture'
import { useCopiedItem } from '../copied-item/copied-item-store'
import { useLive } from './live-store'
import { textsIn } from '../i18n/texts'
import { optionWords } from './live-words'
import { useOwnPieces, watchOwnPieces, wearCopied } from './own-pieces-store'
import { CharacterChanged } from './CharacterChanged'
import { usePieceDraft } from './piece-draft'
import { PieceCheck } from './PieceCheck'
import { PiecesOwner, PiecesQuestion } from './WhosePieces'

const LICH = { id: 'a', className: 'lich', level: 37, points: 61 } as const
const MONK = { id: 'b', className: 'monk', level: 12, points: 14 } as const
const LICH_WORDS = 'Lich · Nível 37 · 61 pontos'
const MONK_WORDS = 'Monk · Nível 12 · 14 pontos'
const HELMET = {
  slot: 'Helmet',
  name: 'Old Hood',
  base: null,
  kind: 'helmet',
  rarity: 'rare'
} as const

const character = { level: 37, taken: [1], source: 'game-log', at: null } as const
const live: LiveState = { ...LIVE_OFF, on: true, ai: 'on', character, characters: [LICH, MONK] }
/** The one played last is gone. */
const NOBODY: LiveState = { ...live, character: null }
const ofLich: OwnPieces = { ...NO_PIECES, whose: 'character', character: 'a', everyone: 2 }
const unsure: OwnPieces = { ...NO_PIECES, whose: 'unsure', everyone: 2 }

let tell: (pieces: OwnPieces) => void
let stop: () => void
let main: OwnPieces
const wear = vi.fn(async (_pieces: unknown, _of: string | null) => main)
const givePieces = vi.fn(async () => main)
const movePieces = vi.fn(async () => main)
const answer = vi.fn(async ({ option }: { option: string }) => {
  tell({ ...ofLich, character: option })
  return live
})

/** Main says it, and the screens hear of it. */
async function says(pieces: OwnPieces, state = live): Promise<void> {
  main = pieces
  await act(async () => {
    useLive.setState({ state })
    tell(pieces)
  })
}

beforeEach(async () => {
  vi.clearAllMocks()
  main = NO_PIECES
  useOwnPieces.setState(useOwnPieces.getInitialState())
  usePieceDraft.setState(usePieceDraft.getInitialState())
  const onPiecesChanged = (told: typeof tell): (() => void) => {
    tell = (pieces) => {
      main = pieces
      told(pieces)
    }
    return () => {}
  }
  Object.assign(window, {
    api: {
      poe2Live: {
        wear,
        givePieces,
        movePieces,
        answer,
        onPiecesChanged,
        getPieces: async () => main
      }
    }
  })
  await act(async () => {
    stop = watchOwnPieces()
  })
})
afterEach(() => {
  stop()
  cleanup()
})
const buttons = (): (string | null)[] => screen.getAllByRole('button').map((one) => one.textContent)
const press = (name: string): void => void fireEvent.click(screen.getByRole('button', { name }))

it('asks which character it is only when there are pieces that wait for it', async () => {
  render(<PiecesQuestion />)
  await says({ ...unsure, everyone: 0 }, NOBODY)
  expect(screen.queryByRole('heading')).toBeNull()
  await says(ofLich)
  expect(screen.queryByRole('heading')).toBeNull()
  await says(unsure, NOBODY)
  expect(screen.getByRole('heading').textContent).toBe('Com qual personagem você está?')
  expect(buttons()).toEqual([LICH_WORDS, MONK_WORDS, 'Agora não'])
  press(MONK_WORDS)
  await waitFor(() => expect(screen.queryByRole('heading')).toBeNull())
  expect(answer).toHaveBeenCalledExactlyOnceWith({ question: null, option: 'b' })
})

it('leaves it for later until one is known and lost again', async () => {
  render(<PiecesQuestion />)
  await says(unsure, NOBODY)
  press('Agora não')
  expect(screen.queryByRole('heading')).toBeNull()
  await says(ofLich)
  await says(unsure, NOBODY)
  expect(screen.getByRole('heading')).toBeTruthy()
})

it('asks whose the pieces from before are, once, and lets none be the answer', async () => {
  render(<PiecesQuestion />)
  const worn = ['One', 'Two', 'Three', 'Four', 'Five'].map((name) => ({ ...HELMET, name }))
  const loose = { ...ofLich, unclaimed: { id: '', worn } }
  await says(loose)
  expect(screen.getByRole('heading').textContent).toBe('De quem são estas peças?')
  expect(screen.getByRole('region').textContent).toContain('One, Two, Three, Four e mais 1.')
  expect(buttons()).toEqual([LICH_WORDS, MONK_WORDS, 'De nenhum deles', 'Agora não'])
  press(MONK_WORDS)
  expect(givePieces).toHaveBeenLastCalledWith({ from: '', to: 'b' })
  press('De nenhum deles')
  expect(givePieces).toHaveBeenLastCalledWith({ from: '', to: null })
  press('Agora não')
  // Another character comes, and it is not asked again.
  await says({ ...loose, character: 'b' })
  expect(screen.queryByRole('heading')).toBeNull()
})

it('keeps a copied item once it is known for whom, and never before', async () => {
  const card = copiedCard(null)
  await says(unsure, NOBODY)
  const kept = wearCopied(card, 'Helmet')
  await act(async () => {})
  expect(useOwnPieces.getState()).toMatchObject({ worn: null, waiting: { card: card.id } })
  wear.mockClear()
  await says({ ...ofLich, character: 'b' })
  expect(await kept).toBe(true)
  expect(wear).toHaveBeenCalledExactlyOnceWith([{ slot: 'Helmet', text: card.text }], 'b')
  expect(useOwnPieces.getState()).toMatchObject({ waiting: null, worn: { slot: 'Helmet' } })
  // Of the one before: its "undo" would take from the other.
  await says(ofLich)
  expect(useOwnPieces.getState().worn).toBeNull()
})

it('keeps nothing when the person leaves the question for later', async () => {
  render(<PiecesQuestion />)
  await says({ ...unsure, everyone: 0 }, NOBODY)
  let kept: Promise<boolean>
  await act(async () => {
    kept = wearCopied(copiedCard(null), 'Helmet')
  })
  press('Agora não')
  expect(await kept!).toBe(false)
  expect(useOwnPieces.getState()).toMatchObject({ worn: null, waiting: null })
})

it('says whose the pieces are, and starts again for another character', async () => {
  useBuild.setState({ build: {} as Poe2Build })
  useCopiedItem.setState({ state: { on: true, broken: false, card: null } })
  await says({ ...ofLich, worn: [HELMET] })
  render(<PieceCheck />)
  expect(screen.getByText(/^Peças de:/).textContent).toContain(LICH_WORDS)
  const copied = copiedCard(null)
  const card = { ...copied, head: { ...copied.head, kind: 'helmet' as const } }
  act(() => useCopiedItem.setState({ state: { on: true, broken: false, card } }))
  const save = (): HTMLButtonElement => screen.getByRole('button', { name: /^Guardar/ })
  expect(save().textContent).toBe('Guardar 1 peça')
  press('Trocar')
  press(MONK_WORDS)
  await waitFor(() => expect(screen.getByText(/^Peças de:/).textContent).toContain(MONK_WORDS))
  // What was copied was on the other one.
  expect(save().disabled).toBe(true)
  act(() =>
    useCopiedItem.setState({ state: { on: true, broken: false, card: { ...card, id: 'next' } } })
  )
  await says(unsure, NOBODY)
  expect(save().disabled).toBe(true)
  press(MONK_WORDS)
  // It was copied while the app was asking: it is for the one they say.
  await waitFor(() => expect(save().disabled).toBe(false))
})

const switched = { id: 'q', from: 'a', to: 'b' }
const ofMonk = { ...ofLich, character: 'b' }

it('says once that the character changed, with the way back', async () => {
  render(<CharacterChanged />)
  await says(ofLich)
  expect(screen.queryByRole('heading')).toBeNull()
  const now = { ...live, characters: [MONK, LICH], switched }
  await says(ofMonk, now)
  expect(screen.getByRole('heading').textContent).toBe(`Agora você está com ${MONK_WORDS}`)
  expect(buttons()).toEqual([`Voltar para ${LICH_WORDS}`, 'Certo'])
  press('Certo')
  expect(screen.queryByRole('heading')).toBeNull()
  await says(ofMonk, { ...now, switched: { ...switched, id: 'later' } })
  press(`Voltar para ${LICH_WORDS}`)
  await waitFor(() => expect(answer).toHaveBeenCalledWith({ question: null, option: 'a' }))
})

it('offers to pass what was kept for the one before, however the change came', async () => {
  render(<CharacterChanged />)
  const strayed = { from: 'a', to: 'b', worn: [HELMET] }
  const now = { ...live, characters: [MONK, LICH] }
  await says({ ...ofMonk, strayed }, now)
  expect(screen.getByRole('heading').textContent).toBe('De quem são estas peças?')
  expect(screen.getByRole('region').textContent).toContain(`guardei para ${LICH_WORDS}: Old Hood.`)
  expect(buttons()).toEqual([`Passar para ${MONK_WORDS}`, 'Está certo assim'])
  await says({ ...ofMonk, strayed }, { ...now, switched })
  expect(buttons()).toHaveLength(3)
  press(`Passar para ${MONK_WORDS}`)
  await waitFor(() => expect(screen.queryByRole('heading')).toBeNull())
  expect(movePieces).toHaveBeenCalledExactlyOnceWith({ from: 'a', to: 'b', slot: null })
})

it('shows whose they are, and changes it with two presses', async () => {
  render(<PiecesOwner words="wearFor" />)
  await says(ofLich, { ...live, characters: [LICH] })
  expect(screen.queryByRole('button')).toBeNull()
  await says(ofLich)
  expect(document.body.textContent).toContain(`Vai para ${LICH_WORDS}.`)
  press('Trocar')
  expect(buttons()).toEqual(['Trocar', MONK_WORDS])
  press(MONK_WORDS)
  await waitFor(() => expect(document.body.textContent).toContain(`Vai para ${MONK_WORDS}.`))
  await waitFor(() => expect(buttons()).toEqual(['Trocar']))
})

it('passes one kept piece to another character', async () => {
  useBuild.setState({ build: {} as Poe2Build })
  useCopiedItem.setState({ state: { on: true, broken: false, card: null } })
  await says({ ...ofLich, worn: [HELMET] })
  render(<PieceCheck />)
  press('Elmo: Old Hood')
  press('É de outro personagem')
  press(MONK_WORDS)
  expect(movePieces).toHaveBeenCalledExactlyOnceWith({ from: 'a', to: 'b', slot: 'Helmet' })
})

it('tells apart two characters that look the same', async () => {
  const twin = (id: string) => ({ ...LICH, id })
  const [first, second] = [twin('2026/12/01 10:00:08/101'), twin('2026/12/03 21:15:00/101')]
  render(<PiecesOwner words="wearFor" />)
  await says({ ...ofLich, character: first.id }, { ...live, characters: [first, second, MONK] })
  expect(document.body.textContent).toContain(`${LICH_WORDS} · primeiro ponto em 01/12, 10:00`)
  fireEvent.click(screen.getByRole('button', { name: 'Trocar' }))
  screen.getByRole('button', { name: `${LICH_WORDS} · primeiro ponto em 03/12, 21:15` })
  screen.getByRole('button', { name: MONK_WORDS })
})

it('does not say it was kept when the game showed another character just then', async () => {
  await says(ofLich)
  wear.mockResolvedValueOnce({ ...ofLich, character: 'b' })
  expect(await wearCopied(copiedCard(null), 'Ring 1')).toBe(false)
  expect(wear.mock.lastCall?.[1]).toBe('a')
  expect(useOwnPieces.getState().worn).toBeNull()
})

it('says one point as one', () => {
  expect(optionWords(textsIn('pt'), { ...MONK, points: 1 })).toBe('Monk · Nível 12 · 1 ponto')
  expect(optionWords(textsIn('en'), { ...MONK, points: 1 })).toBe('Monk · Level 12 · 1 point')
})
