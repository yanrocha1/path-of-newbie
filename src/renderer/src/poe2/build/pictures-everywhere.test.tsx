// @vitest-environment happy-dom
import { cleanup, render } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { headOfItem } from '../../../../shared/poe2/copied-item'
import type { OwnSlot } from '../../../../shared/poe2/live'
import type { Offer, ShoppingPiece } from '../../../../shared/poe2/shopping'
import type { SwapCard, SwapPiece } from '../../../../shared/poe2/swap'
import { PieceBoard, type BoardPiece } from '../live/PieceBoard'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { PieceForSale, PieceRow } from '../shopping/ShoppingPieces'
import { SwapSides } from '../swap/SwapSides'
import { ownArt } from './piece-art'

// Which picture each place asks for; how one comes is GamePicture's own test.
vi.mock('../pictures/GamePicture', () => ({
  GamePicture: ({ of }: { of: string | null }) => <i data-of={of} />
}))

afterEach(() => {
  cleanup()
  usePoe2Preferences.setState({ character: 'none' })
})

const asked = (screen: React.JSX.Element): readonly (string | null)[] => {
  const { container } = render(screen)
  const all = [...container.querySelectorAll('[data-of]')].map((one) => one.getAttribute('data-of'))
  cleanup()
  return all
}

const PIECES = [
  ['magic', 'Heavy Crude Bow of the Fox', 'base:Crude Bow'],
  ['rare', 'Invented Song\nCrude Bow', 'base:Crude Bow'],
  ['rare', 'Crude Bow', 'base:Crude Bow'],
  ['unique', 'Widowhail\nCrude Bow', 'unique:Widowhail'],
  ['unique', 'Crude Bow', 'base:Crude Bow'],
  ['normal', 'Crude Bow', 'base:Crude Bow']
] as const

it.each(PIECES)('asks for the same picture of a %s %j where it is bought', (rarity, head, key) => {
  const text = `Rarity: ${rarity[0]!.toUpperCase()}${rarity.slice(1)}\n${head}\n--------\nItem Level: 12`
  const offer = {
    id: 'a',
    name: head,
    text,
    amount: 1,
    cost: 1,
    currency: 'divine',
    before: {},
    after: {}
  } as Offer
  const piece = {
    place: 'Weapon 1',
    status: 'bought',
    paid: 1,
    most: 1,
    offer,
    needs: []
  } as unknown as ShoppingPiece
  expect(asked(<PieceRow piece={piece} currency="divine" />)).toEqual([key])
  expect(
    asked(<PieceForSale piece={piece} offer={offer} currency="divine" isFirst number={null} />)
  ).toEqual([key])
  // Only planned: there is no item yet to show.
  const planned = { ...piece, status: 'planned', offer: null } as ShoppingPiece
  expect(asked(<PieceRow piece={planned} currency="divine" />)).toEqual([])
})

it.each(PIECES)('and of a %s %j where it is kept', (rarity, head, key) => {
  const text = `Item Class: Bows\nRarity: ${rarity}\n${head}\n--------\nItem Level: 12`
  const own = headOfItem(text)
  const kept = new Map<OwnSlot, BoardPiece>([['Weapon 1', { ...own, art: ownArt(own) }]])
  const board = <PieceBoard copied={new Map()} kept={kept} chosen={null} onChoose={() => {}} />
  expect(asked(board).filter(Boolean)).toEqual([key])
})

it.each(PIECES)('and of a %s %j in a swap', (rarity, head, key) => {
  // As the reader of items gives it: with one line, the name is the base too.
  const [name, base = name] = head.split('\n') as [string, string?]
  const piece = { name, base, rarity: rarity.toUpperCase(), lines: [] } as SwapPiece
  const card = { kind: 'item', slot: 'weapon', out: [piece], in: [] } as unknown as SwapCard
  expect(asked(<SwapSides card={card} />)).toEqual([key])
})
