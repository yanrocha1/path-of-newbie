// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { headOfItem, type CopiedItemCard } from '../../../../shared/poe2/copied-item'
import { readJewels } from '../../../../shared/poe2/windows/playing-jewels'
import { Over } from '../glance/OverView'
import { WholeItem } from '../glance/WholeItem'
import { textsIn } from '../i18n/texts'
import { WearCopied, wornIn } from '../live/WearCopied'
import { useOwnPieces } from '../live/own-pieces-store'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { SocketNews } from '../tree/SocketBox'
import { WearHere } from './WearHere'
import { CopiedBrief } from './CopiedBrief'
import { CopiedItem } from './CopiedItem'
import { copiedCard } from './copied-item.fixture'

const TEXT = [
  'Item Class: Jewels',
  'Rarity: Rare',
  'Invented Star',
  'Emerald',
  '--------',
  '4% increased Attack Speed'
].join('\r\n')
const jewel = (more: Partial<CopiedItemCard> = {}, text = TEXT): CopiedItemCard => ({
  ...copiedCard({ place: null }),
  head: headOfItem(text),
  text,
  ...more
})
const texts = textsIn('pt')
const HINT = 'Usa esta joia? Ctrl+C duas vezes nela.'
const BUTTON = 'Uso esta joia'
const said = (): string => document.body.textContent ?? ''
const button = (name: string): HTMLElement | null => screen.queryByRole('button', { name })
const on = { texts, onSearch: vi.fn(), onClose: vi.fn() }
const wearOf = (card: CopiedItemCard, more = {}): React.JSX.Element => (
  <WearCopied card={card} texts={texts} worn={wornIn(card)} onWear={vi.fn()} {...more} />
)

afterEach(cleanup)

it('has the button where it can be pressed, and says nothing of copying twice beside it', () => {
  const card = jewel()
  const onJewel = vi.fn()
  for (const Card of [CopiedItem, CopiedBrief]) {
    render(<Card card={card} {...on} wear={wearOf(card, { onJewel })} />)
    fireEvent.click(button(BUTTON)!)
    expect(said()).not.toContain(HINT)
    cleanup()
  }
  expect(onJewel).toHaveBeenCalledTimes(2)
})

it('says how to copy it where nothing can be pressed', () => {
  const card = jewel()
  const wear = wearOf(card, { onJewel: vi.fn() })
  // The small window with the mouse going to the game, a window with no such button, and the card over it.
  for (const shown of [
    <CopiedItem key="still" card={card} {...on} still wear={wear} />,
    <CopiedItem key="none" card={card} {...on} />,
    <Over key="over" card={card} texts={texts} />
  ]) {
    render(shown)
    expect(said()).toContain(HINT)
    expect(button(BUTTON)).toBeNull()
    cleanup()
  }
  render(<Over card={jewel()} texts={textsIn('en')} />)
  expect(said()).toContain('Using this jewel? Ctrl+C on it twice.')
})

it('does not say it of one not identified, nor of one that is already theirs', () => {
  const same = { result: copiedCard({ answer: 'same', place: null }).result }
  for (const card of [jewel({}, `${TEXT}\r\nUnidentified`), jewel(same)]) {
    render(<Over card={card} texts={texts} />)
    expect(said()).not.toContain(HINT)
    cleanup()
  }
})

it('says that copying twice put it in the tree, with its Undo, or what is left to choose', () => {
  const kept = { is: 'kept', slot: 'Jewel 7', instead: [], already: false, character: 'a' } as const
  const onUndo = vi.fn()
  const card = jewel({ kept })
  render(<CopiedItem card={card} {...on} wear={wearOf(card, { onUndo })} />)
  expect(said()).toContain('Posta na árvore')
  fireEvent.click(button('Desfazer')!)
  expect(onUndo).toHaveBeenCalledOnce()
  cleanup()
  for (const [why, words] of [
    ['full-sockets', 'encaixes cheios. Escolha no app qual joia sai.'],
    ['limit', 'o jogo não deixa usar mais uma. Escolha no app qual sai.'],
    ['which-socket', texts.t('keptWhichSocket')]
  ] as const) {
    render(<Over card={jewel({ kept: { is: 'not-kept', why } })} texts={texts} />)
    expect(said()).toContain(words)
    cleanup()
  }
})

const AT = { x: 0, y: 0, width: 400, height: 600 }
const whole = (card: CopiedItemCard, form: 'whole' | 'column'): React.JSX.Element => (
  <WholeItem
    whole={{ form, at: AT, card, lines: 'none', shortcut: 'F9' } as never}
    texts={texts}
    act={vi.fn()}
  />
)
const RING =
  'Item Class: Rings\r\nRarity: Rare\r\nDoom Loop\r\nRuby Ring\r\n--------\r\nItem Level: 9'

it('says in each of the three answers of the copy that it was kept, and that it can be undone', () => {
  const put = { is: 'kept', instead: [], already: false, character: 'a' } as const
  const inTree = jewel({ kept: { ...put, slot: 'Jewel 7' } })
  const renewed = jewel({ kept: { ...put, slot: 'Jewel 7', renewed: true } })
  const swapped = jewel({ kept: { ...put, slot: 'Ring 1', instead: ['Old Loop'] } }, RING)
  for (const [card, words] of [
    [inTree, ['Posta na árvore']],
    [renewed, ['Posta na árvore', 'Entrou no lugar da versão antiga dela.']],
    [swapped, [`Guardado: ${texts.t('slotRing1')}`, 'Saiu: Old Loop']]
  ] as const) {
    for (const shown of [
      <Over key="simple" card={card} texts={texts} />,
      whole(card, 'column'),
      whole(card, 'whole')
    ]) {
      render(shown)
      for (const one of [...words, 'Dá para desfazer no app.']) {
        expect(said()).toContain(one)
      }
      cleanup()
    }
  }
  // Nothing changed, so nothing goes back.
  const same = jewel({ kept: { ...put, slot: 'Jewel 7', already: true } })
  for (const shown of [<Over key="simple" card={same} texts={texts} />, whole(same, 'column')]) {
    render(shown)
    expect(said()).toContain('Já estava ali.')
    expect(said()).not.toContain('desfazer')
    cleanup()
  }
})

it('says on the card of any piece what its Undo could not put back', () => {
  usePoe2Preferences.setState({ language: 'pt' })
  const card = jewel({}, RING)
  for (const [names, words] of [
    [['Old Loop'], 'O lugar de Old Loop já tem outra peça, que ficou'],
    [[], 'Esse lugar já tem outra peça, que ficou']
  ] as const) {
    useOwnPieces.setState({ notBack: { card: card.id, names } })
    render(<WearHere card={card} />)
    expect(said()).toContain(words)
    cleanup()
  }
  useOwnPieces.setState({ notBack: { card: 'another', names: [] } })
  render(<WearHere card={card} />)
  expect(said()).not.toContain('outra peça')
})

it.each([
  ['full-sockets', [1, 2], 'Seus encaixes estão cheios. Qual sai para entrar New?', [1, 2]],
  ['same-name', [2, 3], 'Já há uma New na árvore. Troque a que está lá', [2]],
  ['limit', [2], 'O jogo não deixa usar mais uma New. Qual sai?', [2]],
  ['which-socket', [3], texts.t('jewelChoose', { name: 'New' }), []]
] as const)('asks on the tree which one comes out, by its name: %s', (why, among, words, outs) => {
  const act = vi.fn()
  const mine = [
    { socket: 1, name: 'First', drawn: [] },
    { socket: 2, name: 'Second', drawn: [] }
  ]
  // As another window gets it.
  const jewels = readJewels(
    structuredClone({ sockets: [1, 2, 3], mine, choosing: 'New', asks: { why, among } })
  )
  render(<SocketNews jewels={jewels} act={act} texts={texts} />)
  expect(said()).toContain(words)
  for (const name of ['First', 'Second']) {
    const out = button(`Tirar ${name}`)
    if (out) {
      fireEvent.click(out)
    }
  }
  expect(act.mock.calls.map(([{ name, id }]) => [name, id])).toEqual(
    outs.map((id) => ['playing-socket', id])
  )
})

it('sends them to the tree when two have the same name, which says nothing of which one', () => {
  const mine = [1, 2].map((socket) => ({ socket, name: 'Twin', drawn: [] }))
  const asks = { why: 'limit', among: [1, 2] } as const
  const jewels = readJewels({ sockets: [1, 2, 3], mine, choosing: 'Twin', asks })
  render(<SocketNews jewels={jewels} act={vi.fn()} texts={texts} />)
  expect(said()).toContain('Qual sai? Clique nela na árvore.')
  expect(button('Tirar Twin')).toBeNull()
  expect(button('Cancelar')).not.toBeNull()
})

it('still gives the way back of the jewel before while it asks about the next one', () => {
  const act = vi.fn()
  const asks = { why: 'which-socket', among: [2] } as const
  const news = { is: 'placed', name: 'First' } as const
  const jewels = readJewels({ sockets: [1, 2], mine: [], choosing: 'Second', asks, news })
  render(<SocketNews jewels={jewels} act={act} texts={texts} />)
  expect(said()).toContain(texts.t('jewelPlaced', { name: 'First' }))
  expect(said()).toContain(texts.t('jewelChoose', { name: 'Second' }))
  fireEvent.click(button(texts.t('undo'))!)
  expect(act).toHaveBeenCalledWith({ name: 'playing-unwear' })
})
