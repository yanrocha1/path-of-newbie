// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { CopiedItemCard, CopiedHead } from '../../../../shared/poe2/copied-item'
import { LIVE_OFF, NO_PIECES, usualPlaces } from '../../../../shared/poe2/live'
import { useBuild } from '../build/current-build'
import { copiedCard } from '../copied-item/copied-item.fixture'
import { useKeptBuilds } from '../build/kept-builds'
import { useCopiedItem } from '../copied-item/copied-item-store'
import { textsIn } from '../i18n/texts'
import type { Poe2Build } from '../../../../shared/poe2/build'
import { useLive } from './live-store'
import {
  buildSavedAgain,
  rightPlace,
  undoWear,
  useOwnPieces,
  wearCopied,
  wearThere
} from './own-pieces-store'
import { usePieceDraft } from './piece-draft'
import { PieceCheck, placed } from './PieceCheck'
import { WearCopied } from './WearCopied'

const wear = vi.fn(async () => ({ ...NO_PIECES, canUndo: true }))
const takeOff = vi.fn(async () => ({ worn: [], canUndo: true }))
const undo = vi.fn(async () => ({ worn: [], canUndo: false }))

beforeEach(() => {
  vi.clearAllMocks()
  usePieceDraft.setState({ copied: [], of: null })
  Object.assign(window, { api: { poe2Live: { wear, takeOff, undoWear: undo } } })
  useOwnPieces.setState({
    pieces: NO_PIECES,
    worn: null,
    tookOver: []
  })
})
afterEach(cleanup)

const cardOf = (kind: CopiedHead['kind']): CopiedItemCard => {
  const card = copiedCard(null)
  return { ...card, head: { ...card.head, kind } }
}
const show = (kind: CopiedHead['kind']) => {
  const onWear = vi.fn()
  render(<WearCopied card={cardOf(kind)} texts={textsIn('pt')} onWear={onWear} />)
  return onWear
}
const press = (name: string): void => void fireEvent.click(screen.getByRole('button', { name }))

it('asks where only when there is more than one place', () => {
  const onHelmet = show('helmet')
  press('Estou usando')
  expect(onHelmet).toHaveBeenCalledExactlyOnceWith('Helmet')
  cleanup()
  const onRing = show('ring')
  press('Estou usando')
  expect(onRing).not.toHaveBeenCalled()
  press('Anel 2')
  expect(onRing).toHaveBeenCalledExactlyOnceWith('Ring 2')
})

it('says who it goes to before it keeps the piece', () => {
  const props = { texts: textsIn('pt'), onWear: vi.fn(), owner: 'Lich · Nível 37' }
  render(<WearCopied card={cardOf('ring')} {...props} />)
  expect(document.body.textContent).toContain('Vai para Lich · Nível 37.')
  press('Estou usando')
  expect(document.body.textContent).toContain('Vai para Lich · Nível 37. Onde?')
})

it('offers the second set of weapons only when the item serves there', () => {
  const onWear = vi.fn()
  const place = { slot: 'Weapon 1 Swap', out: null, skill: 'Arc' }
  const card = { ...copiedCard({ place }), head: cardOf('bow').head }
  render(<WearCopied card={card} texts={textsIn('pt')} onWear={onWear} />)
  press('Estou usando')
  expect(screen.getAllByRole('button')).toHaveLength(2)
  fireEvent.click(screen.getAllByRole('button')[1]!)
  expect(onWear).toHaveBeenCalledExactlyOnceWith('Weapon 1 Swap')
  cleanup()
  const onMain = show('bow')
  press('Estou usando')
  expect(onMain).toHaveBeenCalledExactlyOnceWith('Weapon 1')
})

it('says what was not understood before it keeps the piece', () => {
  const onWear = vi.fn()
  const card = { ...cardOf('helmet'), missed: ['Uma frase nova', 'Outra frase nova'] }
  render(<WearCopied card={card} texts={textsIn('pt')} onWear={onWear} />)
  press('Estou usando')
  expect(onWear).not.toHaveBeenCalled()
  expect(screen.getByRole('status').textContent).toContain('Não entendi 2 linhas')
  press('Elmo')
  expect(onWear).toHaveBeenCalledExactlyOnceWith('Helmet')
})

it('says in the check that a piece is not identified', () => {
  const card = cardOf('helmet')
  const hidden = { ...card, text: `${card.text}\r\n--------\r\nUnidentified (Tier 5)` }
  useBuild.setState({ build: {} as Poe2Build })
  useCopiedItem.setState({ state: { on: true, broken: false, card: null } })
  render(<PieceCheck />)
  act(() => useCopiedItem.setState({ state: { on: true, broken: false, card: hidden } }))
  expect(document.querySelector('.piece-partly')!.textContent).toContain('no jogo: Elmo')
})

it('lets the person say on which hand the ring is, so that the other one kept stays', () => {
  useBuild.setState({ build: {} as Poe2Build })
  const kept = (['Ring 1', 'Ring 2'] as const).map((slot) => ({
    slot,
    name: `Old ${slot}`,
    base: null,
    kind: 'ring' as const,
    rarity: 'rare' as const
  }))
  useOwnPieces.setState({ pieces: { ...NO_PIECES, worn: kept, canUndo: true } })
  const copied = (id: string, text: string, kind: CopiedHead['kind'] = 'ring'): void =>
    act(() => {
      const card = { ...cardOf(kind), id, text }
      useCopiedItem.setState({ state: { on: true, broken: false, card } })
    })
  useCopiedItem.setState({ state: { on: true, broken: false, card: null } })
  render(<PieceCheck />)
  const said = (): string => screen.getByRole('status').textContent!
  copied('a', 'new')
  expect(said()).toContain('Old Ring 1 → ')
  press('Pôr em Anel 2')
  expect(said()).toContain('Old Ring 2 → ')
  // With both copied they change hands.
  copied('b', 'other')
  press('Pôr em Anel 2')
  // A shield is never sent to the main hand.
  copied('c', 'sword', 'sword')
  copied('d', 'shield', 'shield')
  expect(screen.queryByRole('button', { name: /^Pôr em/ })).toBeNull()
  press('Guardar 4 peças')
  expect(wear).toHaveBeenCalledExactlyOnceWith(
    [
      { slot: 'Ring 1', text: 'new' },
      { slot: 'Ring 2', text: 'other' },
      { slot: 'Weapon 1', text: 'sword' },
      { slot: 'Weapon 2', text: 'shield' }
    ],
    null
  )
})

it('says of a piece in English too that a line of it is not counted, once the engine tells', () => {
  useBuild.setState({ build: {} as Poe2Build })
  useCopiedItem.setState({ state: { on: true, broken: false, card: null } })
  render(<PieceCheck />)
  const card = cardOf('helmet')
  const show = (result: CopiedItemCard['result']): void =>
    act(() =>
      useCopiedItem.setState({ state: { on: true, broken: false, card: { ...card, result } } })
    )
  show(null)
  show(copiedCard({}).result)
  expect(document.querySelector('.piece-partly')).toBeNull()
  show(copiedCard({ unread: 'A line never made' }).result)
  expect(document.querySelector('.piece-partly')!.textContent).toContain('destas peças: Elmo')
})

it('never keeps two weapons no one can hold together: the last copied one stays', () => {
  useBuild.setState({ build: {} as Poe2Build })
  useCopiedItem.setState({ state: { on: true, broken: false, card: null } })
  render(<PieceCheck />)
  for (const kind of ['bow', 'quiver', 'helmet', 'shield'] as const) {
    const card = { ...cardOf(kind), id: kind, text: kind }
    act(() => useCopiedItem.setState({ state: { on: true, broken: false, card } }))
  }
  press('Guardar 2 peças')
  expect(wear).toHaveBeenCalledExactlyOnceWith(
    [
      { slot: 'Helmet', text: 'helmet' },
      { slot: 'Weapon 2', text: 'shield' }
    ],
    null
  )
})

it('still has what was copied and not kept when it opens again, but not for another character', () => {
  useBuild.setState({ build: {} as Poe2Build })
  useCopiedItem.setState({ state: { on: true, broken: false, card: null } })
  const playing = (character: string | null): void =>
    act(() => {
      const whose = character === null ? 'unsure' : 'character'
      useOwnPieces.setState({ pieces: { ...NO_PIECES, whose, character } })
    })
  const copied = (id: string): void =>
    act(() => {
      const card = { ...cardOf('helmet'), id, result: copiedCard({ unread: 'A line' }).result }
      useCopiedItem.setState({ state: { on: true, broken: false, card } })
    })
  const saves = (): HTMLButtonElement =>
    document.querySelector('.piece-keep > .piece-answers .primary')!
  // Copied while nobody was known, it is for who comes, with the window open or not.
  playing(null)
  const first = render(<PieceCheck />)
  copied('a')
  expect(saves().textContent).toBe('Guardar 1 peça')
  expect(saves().disabled).toBe(true)
  first.unmount()
  playing('one')
  playing('two')
  render(<PieceCheck />)
  expect(saves().textContent).toBe('Guardar peças')
  playing('one')
  expect(saves().textContent).toBe('Guardar 1 peça')
  expect(saves().disabled).toBe(false)
  // The other one's own copies do take their place.
  playing('two')
  copied('b')
  expect(saves().textContent).toBe('Guardar 1 peça')
  playing('one')
  expect(saves().textContent).toBe('Guardar peças')
})

it('has nothing left to keep after it was kept', async () => {
  useBuild.setState({ build: {} as Poe2Build })
  useCopiedItem.setState({ state: { on: true, broken: false, card: null } })
  render(<PieceCheck />)
  act(() => useCopiedItem.setState({ state: { on: true, broken: false, card: cardOf('helmet') } }))
  await act(async () => press('Guardar 1 peça'))
  cleanup()
  expect(usePieceDraft.getState().copied).toEqual([])
})

it('says which of the checked pieces it did not understand whole', () => {
  useBuild.setState({ build: {} as Poe2Build })
  useCopiedItem.setState({ state: { on: true, broken: false, card: null } })
  render(<PieceCheck />)
  const card = { ...cardOf('helmet'), missed: ['Uma frase nova'] }
  act(() => useCopiedItem.setState({ state: { on: true, broken: false, card } }))
  expect(document.querySelector('.piece-partly')!.textContent).toContain('destas peças: Elmo')
})

it('offers nothing for what has no place of its own', () => {
  show('jewel')
  show(null)
  expect(screen.queryAllByRole('button')).toEqual([])
})

it('says where it was kept, with the way back', () => {
  const onUndo = vi.fn()
  const card = cardOf('ring')
  render(
    <WearCopied card={card} texts={textsIn('pt')} worn="Ring 1" onWear={vi.fn()} onUndo={onUndo} />
  )
  expect(screen.getByRole('status').textContent).toContain('Anel 1')
  press('Desfazer')
  expect(onUndo).toHaveBeenCalledOnce()
})

it('remembers the card it kept until that is undone, and not one that was not kept', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const card = cardOf('ring')
  wear.mockRejectedValueOnce(new Error('disk'))
  expect(await wearCopied(card, 'Ring 1')).toBe(false)
  expect(useOwnPieces.getState().worn).toBeNull()
  expect(await wearCopied(card, 'Ring 1')).toBe(true)
  expect(wear).toHaveBeenLastCalledWith([{ slot: 'Ring 1', text: card.text }], null)
  expect(useOwnPieces.getState().worn).toEqual({ card: card.id, slot: 'Ring 1' })
  await undoWear()
  expect(useOwnPieces.getState().worn).toBeNull()
})

it('puts each copy in the next free place, and one too many over the last', () => {
  const rings = usualPlaces('ring')
  const copy = (before: Parameters<typeof placed>[0], text: string) =>
    placed(before, { text }, rings)
  const two = copy(copy([], 'one'), 'two')
  expect(two.map(({ slot, text }) => [slot, text])).toEqual([
    ['Ring 1', 'one'],
    ['Ring 2', 'two']
  ])
  // The same one copied again is the same one.
  expect(copy(two, 'one')).toBe(two)
  expect(copy(two, 'three').map(({ text }) => text)).toEqual(['one', 'three'])
  expect(placed(two, { text: 'jewel' }, usualPlaces('jewel'))).toBe(two)
})

it('puts the same ring in the other hand too, while that is free', () => {
  const copy = (before: Parameters<typeof placed>[0], text: string, kind: CopiedHead['kind']) =>
    placed(before, { text }, usualPlaces(kind))
  const twins = copy(copy([], 'one', 'ring'), 'one', 'ring')
  expect(twins.map(({ slot }) => slot)).toEqual(['Ring 1', 'Ring 2'])
  expect(copy(twins, 'one', 'ring')).toBe(twins)
  const sword = copy([], 'one', 'sword')
  expect(copy(sword, 'one', 'sword')).toBe(sword)
})

it('counts each copy once, and takes the other ring back when asked', async () => {
  useBuild.setState({ build: {} as Poe2Build })
  const ring = cardOf('ring')
  const copied = (id: string, result = ring.result): void =>
    act(() =>
      useCopiedItem.setState({ state: { on: true, broken: false, card: { ...ring, id, result } } })
    )
  copied('before')
  render(<PieceCheck />)
  const kept = (): string[] =>
    screen
      .getAllByRole('button')
      .filter((one) => one.dataset.state === 'new')
      .map((one) => one.title)
  expect(kept()).toEqual([])
  copied('a')
  // Its measuring ended: still the same copy.
  copied('a', copiedCard({ answer: 'better' }).result)
  expect(kept()).toEqual(['Anel 1'])
  copied('b')
  expect(kept()).toEqual(['Anel 1', 'Anel 2'])
  expect(screen.getByRole('status').textContent).toContain('também em Anel 2')
  press('Desfazer')
  expect(kept()).toEqual(['Anel 1'])
  expect(screen.getByRole('status').textContent).not.toContain('também em')
  copied('c')
  press('Guardar 2 peças')
  expect(wear).toHaveBeenCalledExactlyOnceWith(
    [
      { slot: 'Ring 1', text: ring.text },
      { slot: 'Ring 2', text: ring.text }
    ],
    null
  )
})

it('shows the piece already kept, the one that takes its place, and the way back from it', () => {
  useBuild.setState({ build: {} as Poe2Build })
  const old = {
    slot: 'Helmet',
    name: 'Old Hood',
    base: null,
    kind: 'helmet',
    rarity: 'magic'
  } as const
  useOwnPieces.setState({ pieces: { ...NO_PIECES, worn: [old], canUndo: true } })
  useCopiedItem.setState({ state: { on: true, broken: false, card: null } })
  render(<PieceCheck />)
  const helmet = (): HTMLElement => screen.getByRole('button', { name: /^Elmo:/ })
  const said = (): string => screen.getByRole('status').textContent!
  expect(helmet().dataset.state).toBe('kept')
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Botas: vazio' }).disabled).toBe(
    true
  )
  fireEvent.click(helmet())
  expect(said()).toContain('já guardadaOld Hood')

  const card = cardOf('helmet')
  const next = { ...card, id: 'new', head: { ...card.head, name: 'New Hood' } }
  act(() => useCopiedItem.setState({ state: { on: true, broken: false, card: next } }))
  expect(helmet().dataset.state).toBe('new')
  expect(helmet().classList).toContain('lit')
  expect(said()).toContain('Old Hood → New Hood')
  press('Desfazer')
  expect(helmet().dataset.state).toBe('kept')
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Guardar peças' }).disabled).toBe(
    true
  )
})

it('lets the newest piece of each place count when the build is saved again, and says which', async () => {
  const build = (slots: Record<string, string>): Poe2Build =>
    ({
      source: { importedAt: 'one day' },
      sets: {
        items: [
          {
            id: '1',
            slots: Object.fromEntries(
              Object.entries(slots).map(([slot, name]) => [slot, { name, lines: [] }])
            )
          }
        ]
      }
    }) as unknown as Poe2Build
  const old = build({ 'Ring 1': 'A', 'Ring 2': 'B', Helmet: 'C', Boots: 'D' })
  const next = build({ 'Ring 1': 'A', 'Ring 2': 'New', Helmet: 'New' })
  const kept = (['Ring 1', 'Ring 2', 'Boots'] as const).map((slot) => ({
    slot,
    name: 'Mine',
    base: null,
    kind: null,
    rarity: 'rare' as const
  }))
  useOwnPieces.setState({ pieces: { ...NO_PIECES, worn: kept, canUndo: true } })
  await buildSavedAgain(old, old, '1')
  await buildSavedAgain(old, next, 'gone')
  // The person plays somebody else, and the pieces are of that one.
  useLive.setState({ state: { ...LIVE_OFF, on: true, saidBuild: 'other' } })
  useKeptBuilds.setState({
    kept: [{ id: 'other', owner: { exact: ['|at another day'] } }] as never
  })
  await buildSavedAgain(old, next, '1')
  useKeptBuilds.setState({ kept: [] })
  useLive.setState({ state: null })
  expect(takeOff).not.toHaveBeenCalled()
  // Only where the person kept one and the build brings another; an empty place brings none.
  await buildSavedAgain(old, next, '1')
  expect(takeOff).toHaveBeenCalledExactlyOnceWith(['Ring 2'], null)
  expect(useOwnPieces.getState().tookOver).toEqual(['Ring 2'])
  await undoWear()
  expect(useOwnPieces.getState().tookOver).toEqual([])
})

it('says that a piece is in the other place only when it is there', async () => {
  const card = cardOf('ring')
  const { name, base, kind, rarity } = card.head
  const there = { slot: 'Ring 2' as const, name, base, kind, rarity }
  const right = vi.fn(async () => ({ ...NO_PIECES, worn: [there] }))
  Object.assign(window.api.poe2Live, { rightPlace: right })
  const worn = { card: card.id, slot: 'Ring 1' as const }
  useOwnPieces.setState({ worn })
  expect(await rightPlace(card, 'Ring 2')).toBe(true)
  expect(useOwnPieces.getState().worn).toEqual({ card: card.id, slot: 'Ring 2' })
  // Another ring took its place since then: main moves nothing.
  useOwnPieces.setState({ worn })
  right.mockResolvedValueOnce({ ...NO_PIECES, worn: [{ ...there, name: 'Another' }] })
  expect(await rightPlace(card, 'Ring 2')).toBe(false)
  expect(useOwnPieces.getState().worn).toBeNull()
})

const KEPT = { is: 'kept', slot: 'Ring 1', instead: [], character: null } as const

it('offers the other hand for a second ring with the very same words', async () => {
  const right = vi.fn(async () => NO_PIECES)
  Object.assign(window.api.poe2Live, { rightPlace: right })
  const card = { ...cardOf('ring'), kept: { ...KEPT, already: true } }
  const onRight = vi.fn()
  const props = { texts: textsIn('pt'), onWear: vi.fn(), onRight }
  const { rerender } = render(<WearCopied card={card} {...props} />)
  press('Também no Anel 2')
  expect(onRight).toHaveBeenCalledExactlyOnceWith('Ring 2')
  // It is one more of them: the first one stays where it is.
  useOwnPieces.setState({ worn: { card: card.id, slot: 'Ring 1' } })
  expect(await wearThere(card, 'Ring 2')).toBe(true)
  expect(wear).toHaveBeenCalledExactlyOnceWith([{ slot: 'Ring 2', text: card.text }], null)
  expect(right).not.toHaveBeenCalled()
  // With both kept there is no other hand left, and nothing to say.
  const both = { ...KEPT, already: true, equal: ['Ring 2'] } as const
  rerender(<WearCopied card={{ ...card, kept: both }} {...props} />)
  expect(screen.queryByRole('button')).toBeNull()
  const second = { ...KEPT, slot: 'Ring 2', already: false, equal: ['Ring 1'] } as const
  rerender(<WearCopied card={{ ...card, kept: second }} {...props} worn="Ring 2" />)
  expect(screen.getAllByRole('button').map((one) => one.textContent)).toEqual(['Desfazer'])
})
