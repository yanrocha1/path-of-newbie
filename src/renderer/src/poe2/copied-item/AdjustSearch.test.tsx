// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import type { CopiedItemCard } from '../../../../shared/poe2/copied-item'
import { textsIn } from '../i18n/texts'
import { AdjustSearch } from './AdjustSearch'
import { copiedCard } from './copied-item.fixture'

afterEach(cleanup)

const texts = textsIn('pt')
const RING =
  'Item Class: Rings\r\nRarity: Rare\r\nInvented Loop\r\nSapphire Ring\r\n--------\r\n+80 to maximum Life'
const card: CopiedItemCard = {
  ...copiedCard({ answer: 'alone', place: null, needs: [], reasons: [] }),
  text: RING,
  worth: {
    is: 'unsure',
    search: {
      status: { option: 'securable' },
      type: '',
      stats: [],
      filters: { type_filters: { filters: {} } }
    },
    lacks: []
  }
}
const least = (): HTMLInputElement =>
  screen.getByRole<HTMLInputElement>('textbox', { name: /^Mínimo/ })
const life = { key: 'life', says: ['+80 de Vida'], value: 80, min: 68, counted: true }

it('keeps what the person typed when another width of the window draws the card elsewhere', async () => {
  const at = (width: string): React.JSX.Element => (
    <article key={width} className="copied-item">
      <AdjustSearch
        card={card}
        texts={texts}
        linesOf={async () => [life]}
        onSearch={() => {}}
        onOpenSite={() => {}}
        onBack={async () => {}}
      />
    </article>
  )
  const { rerender } = render(at('wide'))
  await act(async () => fireEvent.click(screen.getByRole('button', { name: texts.t('adjust') })))
  fireEvent.change(least(), { target: { value: '75' } })
  rerender(at('narrow'))
  expect(least().value).toBe('75')
  // Closed by the person, the card begins again as the app says.
  rerender(<p />)
  rerender(at('wide'))
  expect(screen.queryByRole('textbox')).toBeNull()
})

it('has in the app the same lines, the most of each and the list of the whole search', async () => {
  const has = { life: 90 }
  const ad = {
    amount: 4,
    currency: 'divine',
    listedAt: null,
    itemLevel: 80,
    has,
    isWhole: false,
    more: []
  }
  const found = { worth: card.worth as never, chose: [], total: 1, ads: [ad] }
  render(
    <article className="copied-item">
      <AdjustSearch
        card={{ ...card, adjusted: { found } }}
        texts={texts}
        linesOf={async () => [life]}
        onSearch={() => {}}
        onOpenSite={() => {}}
        onBack={async () => {}}
      />
    </article>
  )
  await act(async () => fireEvent.click(screen.getByRole('button', { name: texts.t('adjust') })))
  expect(screen.getByRole<HTMLInputElement>('textbox', { name: /^Máximo/ }).value).toBe('88')
  expect(screen.getByRole('button', { name: /^4 Divine.*melhor: \+90 de Vida/ })).toBeDefined()
  expect(screen.getByRole('button', { name: texts.t('adsOpenSite') })).toBeDefined()
})
