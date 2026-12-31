// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { CopiedReason } from '../../../../shared/poe2/copied-item'
import { copiedCard } from '../copied-item/copied-item.fixture'
import { textsIn } from '../i18n/texts'
import { PlayingCopied } from './PlayingCopied'

afterEach(cleanup)

const line = (n: number): CopiedReason => ({ is: 'mod', line: `Linha ${n}`, tier: null })

it('shows in the open card every line of the item, and the way to change its search', () => {
  const card = copiedCard({
    answer: 'alone',
    place: null,
    needs: [],
    reasons: [1, 2, 3].map(line),
    alone: {
      slot: 'Ring 1',
      why: 'unknown',
      goal: null,
      meets: null,
      lacks: [],
      more: 2,
      rest: [4, 5].map(line)
    }
  })
  render(
    <PlayingCopied
      view={{ copied: { id: card.id, worn: null }, example: false } as never}
      texts={textsIn('pt')}
      act={vi.fn()}
      card={card}
      open={card.id}
      onOpen={vi.fn()}
      whole={<p />}
      adjust={<button type="button">Ajustar a busca</button>}
      {...({} as object as { tree: never; art: never })}
    />
  )
  for (const n of [1, 2, 3, 4, 5]) {
    expect(screen.getByText(`Linha ${n}`)).toBeTruthy()
  }
  expect(screen.queryByText(/\+2|mais 2/)).toBeNull()
  expect(screen.getByRole('button', { name: 'Ajustar a busca' })).toBeTruthy()
})
