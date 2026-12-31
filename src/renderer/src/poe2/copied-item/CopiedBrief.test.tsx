// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { CopiedItemCard, CopiedResult } from '../../../../shared/poe2/copied-item'
import { textsIn } from '../i18n/texts'
import { CopiedBrief } from './CopiedBrief'
import { copiedCard, copiedWorth } from './copied-item.fixture'

afterEach(cleanup)

const show = (result: Partial<CopiedResult>, more: Partial<CopiedItemCard> = {}) => {
  const on = { onSearch: vi.fn(), onClose: vi.fn() }
  render(<CopiedBrief card={{ ...copiedCard(result), ...more }} texts={textsIn('pt')} {...on} />)
  return on
}

it('says the verdict, the value, and in whose place it goes', () => {
  show({ answer: 'better' }, { worth: { ...copiedWorth, trust: 'low' } })
  expect(screen.getByRole('heading').textContent).toBe('Vale usar')
  expect(document.querySelector('.value-line')?.textContent).toBe(
    'pedem 0,7 a 1,1 Exalted · confiança baixa'
  )
  expect(screen.getByText('No lugar de Old Loop.')).toBeTruthy()
})

it('says once that an attribute is missing, and counts the losses it leaves out', () => {
  show({
    answer: 'trade-off',
    needs: [{ is: 'lack', what: 'int', missing: 12 }],
    reasons: [
      { is: 'number', what: 'life', minion: false, before: 100, after: 200, better: true },
      { is: 'number', what: 'fire', minion: false, before: 60, after: 40, better: false },
      { is: 'number', what: 'cold', minion: false, before: 60, after: 40, better: false }
    ],
    moreWorse: 1
  })
  expect(screen.getByText('Faltam 12 de Inteligência')).toBeTruthy()
  expect(screen.queryByText(/Sem isso/)).toBeNull()
  expect(screen.getByText('No lugar de Old Loop.')).toBeTruthy()
  expect(screen.queryByText('Resistência a dano de frio')).toBeNull()
  expect(screen.getByText('E mais 2 coisas pioram.').closest('footer')).not.toBeNull()
})

it('says when copying it twice kept nothing', () => {
  show({ answer: 'better' }, { kept: { is: 'not-kept', why: 'failed' } })
  expect(screen.getByText('Não consegui guardar. Copie duas vezes de novo.')).toBeTruthy()
})

it('says which other build wants it with the verdict, and a colon only right over its list', () => {
  const mod = { is: 'mod', line: '+4 to Level of all Minion Skills', tier: 1 } as const
  const lich = { className: 'lich', isAnother: false } as const
  show(
    {
      answer: 'other-build',
      why: 'other-weapon',
      place: null,
      reasons: [mod],
      sale: { answer: 'check-price', why: 'many-wanted' }
    },
    { among: [lich], serves: { ...lich, gain: { what: 'damage', percent: 82 }, ready: false } }
  )
  const answer = document.querySelector('.copied-answer')!
  expect(answer.textContent).toContain('Guarde para a sua Lich: +82% de dano')
  expect(answer.textContent).not.toMatch(/procuram isto/)
  const lead = screen.getByText(/procuram isto:$/)
  expect(lead.nextElementSibling?.textContent).toBe(mod.line)
})

it('closes', () => {
  const on = show({ answer: 'better' })
  fireEvent.click(screen.getByRole('button', { name: 'Fechar este item' }))
  expect(on.onClose).toHaveBeenCalledOnce()
})

it('says that the other hand counts as empty, and never to leave what was measured like that', () => {
  show({
    answer: 'not-better',
    place: { slot: 'Weapon 1', out: 'Old Tree, Ashen Staff', emptyHand: true, skill: null },
    reasons: [],
    sale: { answer: 'vendor', why: 'nothing-wanted' }
  })
  expect(screen.getByRole('heading').textContent).toBe('Não melhora a sua build')
  expect(
    screen.getByText(/^Outra mão vazia: pode melhorar\. Comparado com Old Tree, de duas mãos\.$/)
  ).toBeTruthy()
})
