// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AdjustedFound, CopiedItemCard } from '../../../../shared/poe2/copied-item'
import type { AdjustedAd, AdjustLine } from '../../../../shared/poe2/trade'
import { textsIn } from '../i18n/texts'
import { whyNoneAtValue } from './ads-beside-value'
import { rowsOf } from './by-lines'
import { copiedCard } from './copied-item.fixture'
import { SearchByLines } from './SearchByLines'

afterEach(cleanup)

const texts = textsIn('pt')
const line = (key: string, says: string, value: number, more: Partial<AdjustLine> = {}) => ({
  key,
  says: [says],
  value,
  min: value,
  counted: true,
  ...more
})
const LINES: readonly AdjustLine[] = [
  line('life', '+80 de Vida', 80),
  line('fire', '+40% de Fogo', 40),
  line('level', '+3 de Nível', 3),
  line('odd', 'Uma linha inventada', 0, {
    value: null,
    min: null,
    cannot: true,
    isUnread: true,
    counted: false
  })
]
const search = {
  status: { option: 'securable' },
  stats: [],
  filters: { type_filters: { filters: {} } }
} as const
const ad = (
  amount: number,
  has: AdjustedAd['has'],
  more: readonly string[] = [],
  isWhole = false
): AdjustedAd => ({
  amount,
  currency: 'divine',
  listedAt: Date.now() - 3 * 3_600_000,
  itemLevel: 81,
  has,
  isWhole,
  more
})
const found = (more: Partial<AdjustedFound> = {}): AdjustedFound => ({
  worth: { is: 'none', search },
  chose: [],
  total: 0,
  ads: [],
  ...more
})
const range = (atLeast: boolean): AdjustedFound['worth'] => ({
  is: 'range',
  low: 4,
  high: 5,
  currency: 'divine',
  total: 31,
  at: 0,
  league: 'Pretend League',
  search,
  trust: 'medium',
  why: 'some-spread',
  sellers: 9,
  ...(atLeast && { atLeast })
})

function open(
  adjusted?: CopiedItemCard['adjusted'],
  unsought?: string,
  more: Partial<CopiedItemCard> = {},
  compact = false
) {
  const onSearch = vi.fn()
  const card: CopiedItemCard = {
    ...copiedCard({ answer: 'alone', place: null, needs: [], reasons: [] }),
    ...(adjusted && { adjusted }),
    ...more
  }
  function Held(): React.JSX.Element {
    const [rows, setRows] = useState(() => rowsOf(LINES, texts))
    return (
      <SearchByLines
        card={card}
        texts={texts}
        rows={rows}
        onRows={setRows}
        onSearch={onSearch}
        onOpenSite={() => {}}
        unsought={unsought}
        compact={compact}
      />
    )
  }
  render(<Held />)
  return onSearch
}
const box = (name: RegExp): HTMLInputElement => screen.getByRole('checkbox', { name })
const field = (name: RegExp): HTMLInputElement => screen.getByRole('textbox', { name })
const button = (): HTMLElement => screen.getByRole('button', { name: texts.t('adjustSearch') })
const listed = (): HTMLElement[] =>
  within(screen.getByRole('region', { name: texts.t('adsTitle') })).getAllByRole('listitem')

it('begins with every line the site takes, around the number of the item', () => {
  open()
  for (const name of [/Vida/, /Fogo/, /Nível/]) {
    expect(box(name).checked).toBe(true)
  }
  expect(screen.getByRole<HTMLInputElement>('radio', { name: '±10%' }).checked).toBe(true)
  const inFields = (name: string): string[] =>
    ['Mínimo', 'Máximo'].map((end) => field(new RegExp(`^${end}.*${name}`)).value)
  expect(['Vida', 'Fogo', 'Nível'].map(inFields)).toEqual([
    ['72', '88'],
    ['36', '44'],
    ['3', '3']
  ])
  // The number left the name, and what the item has is still there.
  expect(screen.getByText('Fogo').textContent).toBe('Fogo seu: 40%')
  // The one it does not take is there, out, and says why.
  const odd = box(/inventada/)
  expect([odd.checked, odd.disabled]).toEqual([false, true])
  expect(screen.getByText(texts.t('adjustUnread'))).toBeDefined()
})

it('asks the site only on the press of the button, with what is on the screen', () => {
  const onSearch = open()
  fireEvent.change(field(/^Mínimo.*Vida/), { target: { value: '75' } })
  fireEvent.change(field(/^Máximo.*Vida/), { target: { value: '' } })
  fireEvent.click(screen.getByRole('radio', { name: '±20%' }))
  // What the person wrote stays, also what they left without a limit.
  expect(field(/^Mínimo.*Vida/).value).toBe('75')
  expect(field(/^Máximo.*Vida/).value).toBe('')
  expect(field(/^Mínimo.*Fogo/).value).toBe('32')
  expect(field(/^Máximo.*Fogo/).value).toBe('48')
  fireEvent.click(box(/Nível/))
  expect(onSearch).not.toHaveBeenCalled()
  fireEvent.click(button())
  expect(onSearch.mock.calls).toEqual([
    [
      [
        { key: 'life', min: 75 },
        { key: 'fire', min: 32, max: 48 }
      ]
    ]
  ])
})

it('says how long the site wants, and the button asks nothing before', () => {
  const onSearch = open({ now: { is: 'stopped', until: Date.now() + 90_000 } })
  expect(
    screen.getByText(/O site recusou a busca\. Dá para tentar de novo em 2 minutos/)
  ).toBeDefined()
  fireEvent.click(button())
  expect(onSearch).not.toHaveBeenCalled()
})

it('the connection that dropped for the value never shuts a search with these lines', () => {
  const until = Date.now() + 5_000
  const onSearch = open(undefined, undefined, {
    worth: { is: 'failed', why: 'lost', until, search },
    forSale: undefined
  })
  expect(screen.getByText('A conexão com o site caiu. Pode buscar de novo.')).toBeDefined()
  fireEvent.click(button())
  expect(onSearch).toHaveBeenCalledTimes(1)
})

it('a search of theirs that failed is shut for its seconds, and one with other lines is not', () => {
  const until = Date.now() + 45_000
  const onSearch = open({ now: { is: 'failed', until } })
  fireEvent.click(button())
  expect(onSearch).toHaveBeenCalledTimes(1)
  // The same one, which just failed.
  expect(
    screen.getByText('Não deu para buscar no site. Tente de novo em 45 segundos.')
  ).toBeDefined()
  fireEvent.click(button())
  expect(onSearch).toHaveBeenCalledTimes(1)
  fireEvent.click(box(/Fogo/))
  fireEvent.click(button())
  expect(onSearch).toHaveBeenCalledTimes(2)
})

it('asks nothing while the person does not want the site', () => {
  const onSearch = open(undefined, 'Desligado')
  fireEvent.click(button())
  expect(onSearch).not.toHaveBeenCalled()
})

it('with none like it, says so, keeps the lines marked and says which to try without', () => {
  open({ found: found({ tryWithout: 'fire' }) })
  expect(screen.getByRole('heading', { name: 'Nenhum igual à venda' })).toBeDefined()
  expect(screen.getByText('Tente remover primeiro: +40% de Fogo.')).toBeDefined()
  expect(box(/Fogo/).checked).toBe(true)
})

it('each ad says only what is not as in the item, the worse first, and all of it once pressed', () => {
  open({
    found: found({
      total: 31,
      worth: range(false),
      ads: [
        ad(4, { life: 80, fire: 40, level: 3 }, [], true),
        ad(5, { life: 95, fire: 36, level: 3 }),
        ad(6, { life: 80, fire: null, level: 3 })
      ]
    })
  })
  const [same, other, unsaid] = listed()
  expect(same!.textContent).toMatch(/^4 Divine.*há 3 h.*nível do item 81Igual ao seu$/)
  const turns = [...other!.querySelectorAll('.po-change')].map((one) => [
    one.getAttribute('data-turn'),
    one.textContent
  ])
  expect(turns).toEqual([
    ['worse', 'pior: +36%'],
    ['better', 'melhor: +95']
  ])
  expect(other!.textContent).not.toContain('Nível')
  // What the ad does not say is not called the same.
  expect(unsaid!.textContent).not.toContain('Igual ao seu')
  expect(unsaid!.textContent).toContain('1 linha não informada')
  fireEvent.click(within(other!).getByRole('button'))
  expect(other!.textContent).toContain('+3 de Nível (seu: 3)')
  expect(other!.textContent).toContain('(seu: 80)')
})

it('calls an ad the same only when all of the item was compared, and says what else the ad has', () => {
  const same = { life: 80, fire: 40, level: 3 }
  const chaos = '+45% de Caos'
  open({
    found: found({ total: 31, worth: range(false), ads: [ad(4, same), ad(5, same, [chaos])] })
  })
  const [part, more] = listed()
  expect(part!.textContent).toMatch(/Igual nas linhas buscadas$/)
  expect(more!.textContent).toMatch(/Igual nas linhas buscadasTambém tem: \+45% de Caos$/)
  fireEvent.click(within(more!).getByRole('button'))
  expect(more!.textContent).toContain(`Também tem: ${chaos}`)
  expect(document.body.textContent).not.toContain('Igual ao seu')
})

it('says how many there are, and calls no asking price the value of the item', () => {
  open({ found: found({ total: 31, worth: range(false), ads: [ad(4, { life: 80 })] }) })
  expect(screen.getByRole('heading', { name: '31 à venda' })).toBeDefined()
  expect(screen.getByText(/^Da sua busca: pedem 4 a 5 Divine\./)).toBeDefined()
  expect(document.body.textContent).not.toMatch(/[Vv]ale /)
  cleanup()
  open({ found: found({ total: 31, worth: range(true), ads: [ad(4, { life: 60 })] }) })
  // There is one value for the item, and it is not this one.
  expect(screen.getByText(/^Da sua busca: a partir de 4 Divine\./)).toBeDefined()
})

it('says which search the list is of: the one of the value, or the one of the person', () => {
  const { worth: _none, ...forSale } = found({ total: 31, ads: [ad(4, { life: 80 })] })
  open(undefined, undefined, { forSale })
  expect(screen.getByText(/^Da busca do preço\./)).toBeDefined()
  expect(document.body.textContent).not.toMatch(/pedem|Da sua busca/)
  cleanup()
  const chose = [{ key: 'life', says: ['+80 de Vida'], min: 80 }]
  open({ found: found({ total: 5, worth: range(false), chose }) }, undefined, { forSale })
  expect(screen.getByText(/^Da sua busca: pedem 4 a 5/)).toBeDefined()
  expect(screen.queryByText(/^Da busca do preço/)).toBeNull()
})

it('says what an ad is without, first of all, and never calls that one the same', () => {
  const one = { ...ad(4, { life: 80, level: 3 }), lacks: ['fire'] }
  const { worth: _none, ...forSale } = found({ total: 31, ads: [one] })
  open(undefined, undefined, { forSale })
  expect(listed()[0]!.textContent).toMatch(/Não tem: \+40% de Fogo$/)
})

it('says that they are the cheapest in the narrow window too', () => {
  const { worth: _none, ...forSale } = found({
    total: 31,
    ads: [ad(4, { life: 80 }), ad(5, { life: 81 })]
  })
  open(undefined, undefined, { forSale }, true)
  expect(screen.getByText('Da busca do preço. Os 2 mais baratos:')).toBeDefined()
})

describe('when none of the ads asks about the value', () => {
  const ads = (...all: readonly (readonly [number, string])[]): AdjustedFound['ads'] =>
    all.map(([amount, currency]) => ({
      amount,
      currency,
      listedAt: null,
      itemLevel: null,
      has: {},
      isWhole: false,
      more: []
    }))
  const worth = {
    ...range(false),
    is: 'range',
    low: 4,
    high: 5,
    currency: 'divine',
    also: [{ low: 800, high: 1000, currency: 'exalted' }]
  } as Extract<CopiedItemCard['worth'], { is: 'range' }>
  const why = /^O preço (é|fica)/

  it.each([
    [
      'O preço é mais alto que os 2 mais baratos.',
      31,
      [
        [2, 'divine'],
        [600, 'exalted']
      ]
    ],
    [
      'O preço é mais alto do que pedem nestes.',
      2,
      [
        [2, 'divine'],
        [600, 'exalted']
      ]
    ],
    [
      'O preço é mais baixo: já houve parecidos por menos.',
      31,
      [
        [6, 'divine'],
        [1400, 'exalted']
      ]
    ],
    [
      'O preço fica no meio destes.',
      31,
      [
        [3, 'divine'],
        [9, 'divine']
      ]
    ]
  ] as const)('says %s', (said, total, asks) => {
    open(undefined, undefined, { worth, forSale: { chose: [], total, ads: ads(...asks) } })
    expect(screen.getByText(why).textContent).toBe(said)
  })

  const LEAST = [
    'É uma estimativa por baixo. Pode valer mais.',
    'A low estimate. It may be worth more.'
  ]
  const MOST = [
    'É uma estimativa por cima. Pode valer menos.',
    'A high estimate. It may be worth less.'
  ]
  const ABOVE = ['O preço é mais alto que os 2 mais baratos.', 'The price is above the 2 cheapest.']
  const BELOW = [
    'O preço é mais baixo: já houve parecidos por menos.',
    'The price is lower: others like it asked for less.'
  ]
  it.each([
    ['from', 'over it', { atLeast: true }, [6, 9], LEAST],
    ['from', 'on both sides', { atLeast: true }, [3, 9], LEAST],
    ['from', 'under it', { atLeast: true }, [2, 3], ABOVE],
    ['up to', 'under it', { atMost: true }, [2, 3], MOST],
    ['up to', 'on both sides', { atMost: true }, [3, 9], MOST],
    ['up to', 'over it', { atMost: true }, [6, 9], BELOW]
  ] as const)(
    'of a value that is "%s", with ads %s, says only what holds',
    (_, _where, open_, asks, said) => {
      const card = {
        ...copiedCard({ answer: 'alone', place: null, needs: [], reasons: [] }),
        worth: { ...worth, ...open_ }
      }
      const key = whyNoneAtValue(card, {
        total: 31,
        ads: ads(...asks.map((one) => [one, 'divine'] as const))
      })
      expect(
        (['pt', 'en'] as const).map((language) => textsIn(language).t(key!, { n: 2 }))
      ).toEqual(said)
    }
  )

  it.each([
    [
      'one asks for it, in any coin',
      [
        [2, 'divine'],
        [900, 'exalted']
      ]
    ],
    [
      'one is as near as the number on the screen',
      [
        [2, 'divine'],
        [3.9, 'divine']
      ]
    ],
    [
      'one is in a coin the app cannot compare',
      [
        [2, 'divine'],
        [3, 'mirror']
      ]
    ]
  ] as const)('says nothing when %s', (_, asks) => {
    open(undefined, undefined, { worth, forSale: { chose: [], total: 31, ads: ads(...asks) } })
    expect(screen.queryByText(why)).toBeNull()
  })

  it('says nothing of the search of the person, which is not of the value', () => {
    open({ found: found({ ads: ads([2, 'divine']) }) }, undefined, { worth })
    expect(screen.queryByText(why)).toBeNull()
  })
})

it('does not call the search that of the value when the value is of the price file', () => {
  const { worth: _none, ...forSale } = found()
  const price = {
    is: 'price',
    amount: 7,
    currency: 'divine',
    pile: 1,
    uncertain: false,
    at: 0,
    league: 'Pretend League'
  } as never
  open(undefined, undefined, { forSale, price, worth: { is: 'none', search } })
  expect(screen.getByText('Da busca no site.')).toBeDefined()
  cleanup()
  // What others ask for one like it goes before the price of its name.
  open(undefined, undefined, { forSale, price, worth: range(false) as never })
  expect(screen.getByText('Da busca do preço.')).toBeDefined()
})
