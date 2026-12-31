import type { AgentJournalRenderItem } from '../../../../shared/agent-session/journal/agent-session-journal-types'
import { linkReceipt, type TradeOffer } from '../../../../shared/poe2/trade-tools/link-receipt'
import type { Poe2Language } from '../preferences/preferences-store'
import type { tellAnswer } from './pretend-answer.fixture-data'

/** Still looking; a link to one item; or the site asked to wait. All of it is invented. */
export type TradeTalk = 'searching' | 'found' | 'wait'

const TURN = 'pretend-trade'
const link = (packed: string): string =>
  `https://pathofexile2.com/trade/search/poe2/Pretend%20League/${packed}`
const FOUND: readonly TradeOffer[] = [
  {
    opens: 'item',
    link: link('first'),
    title: 'Pretend Loop, Sapphire Ring',
    amount: 18,
    currency: 'exalted',
    spare: link('like')
  }
]
const WORDS: Record<Poe2Language, Record<'asked' | 'found' | 'wait', string>> = {
  pt: {
    asked: 'Tenho 1 divine. Acha um anel melhor que o meu?',
    found:
      'O **Pretend Loop** é o melhor: 84 de vida, e o seu tem 41. Aperte o botão e, no site, viaje até o esconderijo de quem vende.',
    wait: 'O site de trocas pediu uma pausa de uns 12 minutos, então não consegui escolher um anel só. Enquanto isso, o botão abre a **busca** pronta, com vida e resistência a dano de frio.'
  },
  en: {
    asked: 'I have 1 divine. Can you find a better ring than mine?',
    found:
      '**Pretend Loop** is the best: 84 life, and yours has 41. Press the button and, on the site, travel to the hideout of who sells.',
    wait: 'The trade site asked for a pause of about 12 minutes, so I could not choose one ring. Meanwhile, the button opens the **search**, with life and cold resistance.'
  }
}

function itemsOf(
  language: Poe2Language,
  talk: TradeTalk,
  startedAt: number
): AgentJournalRenderItem[] {
  const words = WORDS[language]
  const isOver = talk !== 'searching'
  const offers: readonly TradeOffer[] =
    talk === 'found' ? FOUND : talk === 'wait' ? [{ opens: 'search', link: link('open') }] : []
  const bodies: AgentJournalRenderItem['body'][] = [
    { kind: 'message', role: 'user', blocks: [{ type: 'text', text: words.asked }] },
    {
      kind: 'turn',
      turnId: TURN,
      state: isOver ? 'completed' : 'running',
      userItemId: `${TURN}-0`,
      startedAt,
      ...(isOver ? { outcome: 'success' as const, completedAt: startedAt + 14_000 } : {})
    },
    ...(isOver ? offers : [null]).map((offer, at) => {
      const head = offer && linkReceipt(offer)
      return {
        kind: 'tool-call' as const,
        name: `mcp__game_files__${talk === 'found' ? 'link_to_item' : 'find_items_for_sale'}`,
        input: {},
        callId: `call-${at}`,
        state: head ? ('completed' as const) : ('running' as const),
        ...(head && { output: { head, byteLength: head.length, digest: '', truncated: false } })
      }
    }),
    ...(isOver
      ? [
          {
            kind: 'message' as const,
            role: 'assistant' as const,
            blocks: [{ type: 'text' as const, text: words[talk] }]
          }
        ]
      : [])
  ]
  return bodies.map((body, at) => ({
    itemId: body.kind === 'turn' ? TURN : `${TURN}-${at}`,
    revision: 1,
    sequence: 101 + at,
    observedAt: startedAt + at,
    ...(body.kind !== 'turn' && { turnScope: { kind: 'turn' as const, turnItemId: TURN } }),
    body
  }))
}

export const tellTrade =
  (talk: TradeTalk): typeof tellAnswer =>
  (language, epoch, tell) => {
    const items = itemsOf(language, talk, Date.now())
    setTimeout(() =>
      tell({
        ok: true,
        id: '1',
        _meta: { runtimeId: 'here' },
        result: {
          type: 'batch',
          sessionId: 'witch',
          fence: 1,
          batch: {
            cursor: { epoch, sequence: 100 + items.length },
            items,
            removedItemIds: [],
            submissions: []
          }
        }
      })
    )
    return { unsubscribe: () => undefined }
  }
