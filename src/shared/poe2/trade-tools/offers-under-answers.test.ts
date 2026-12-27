import { expect, it } from 'vitest'
import { linkReceipt, type TradeOffer } from './link-receipt'
import { offersUnderAnswers } from './offers-under-answers'

type Rows = Parameters<typeof offersUnderAnswers>[0]

const offer = (name: string): TradeOffer => ({
  opens: 'item',
  link: `https://pathofexile2.com/trade/search/poe2/League/${name}`,
  title: name
})
const inTurn = (turn: string) => ({ turnScope: { kind: 'turn', turnItemId: turn } as const })
const said = (turn: string, itemId: string): Rows[number] => ({
  itemId,
  ...inTurn(turn),
  body: { kind: 'message', role: 'assistant', blocks: [{ type: 'text', text: itemId }] }
})
const linked = (turn: string, name: string, ...more: string[]): Rows[number] => {
  const links = [name, ...more].map((one) => linkReceipt(offer(one)))
  const head = `${links.join('\n')}\nThe link opens only it.`
  return {
    itemId: `call-${name}`,
    ...inTurn(turn),
    body: {
      kind: 'tool-call',
      name: `game_files_${more.length > 0 ? 'choose_set' : 'link_to_item'}`,
      input: {},
      state: 'completed',
      output: { head, byteLength: head.length, digest: '', truncated: false }
    }
  }
}

it('puts the links of a turn under its last words, and leaves where they are those without any', () => {
  expect(
    offersUnderAnswers([
      said('one', 'looking'),
      linked('one', 'gloves'),
      said('one', 'and another'),
      linked('one', 'boots'),
      said('one', 'the answer'),
      linked('two', 'ring'),
      said('three', 'nothing to buy'),
      said('four', 'before'),
      linked('four', 'belt')
    ])
  ).toEqual([['the answer', [offer('gloves'), offer('boots')]]])
})

it('puts every link of a set there, in the order to buy', () => {
  expect(offersUnderAnswers([linked('one', 'boots', 'ring', 'belt'), said('one', 'go')])).toEqual([
    ['go', [offer('boots'), offer('ring'), offer('belt')]]
  ])
})
