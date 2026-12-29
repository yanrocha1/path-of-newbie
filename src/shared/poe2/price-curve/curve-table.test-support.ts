import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { CURRENT_TRADE_LEAGUE } from '../trade'
import { linesOfItem } from '../trade/copied-lines'
import { byDay, byHalves, bySearch, joined, row, typical } from './curve-measure.test-support'
import { curveValue } from './curve'
import { realPoints } from './real-ads.test-support'
import { ruledOfItem } from './ruling-number'
import { starterText } from './starter-curve'

export const PAID_FILE = 'src/shared/poe2/trade/real-prices/four-pieces.json'
const DAY_29 = Date.parse('2026-12-29T00:00Z')

type Paid = { readonly texto: string; readonly pago_divines: number; readonly app_divines: number }

/** The real pieces that were bought, told by what was for sale before that day. */
export function boughtPieces() {
  const file = JSON.parse(readFileSync(join(process.cwd(), PAID_FILE), 'utf8')) as Record<
    string,
    Paid
  >
  const before = realPoints().filter(({ readAt }) => readAt < DAY_29)
  return ['Grim Mantle', 'Skull Cowl', 'Pain Tread', 'Maelström Sever'].map((name) => {
    const { texto, pago_divines: paid, app_divines: app } = file[name]!
    const ruled = ruledOfItem(linesOfItem(texto)!)
    return {
      name,
      paid,
      app,
      curve: typeof ruled === 'string' ? ruled : curveValue(before, ruled, DAY_29)
    }
  })
}

function measured(): string {
  const all = realPoints()
  const lines = [
    'como | anúncios | não sei | erro típico | até 1,5x | até 2x | >1,5x alto / baixo | na faixa | meia faixa'
  ]
  for (const curve of new Set(all.map((point) => point.curve))) {
    const own = all.filter((point) => point.curve === curve)
    lines.push(
      row(`${curve}: metades`, byHalves(own)),
      row(`${curve}: busca de fora`, bySearch(own)),
      row(`${curve}: até 27, mede 28 e 29`, byDay(own, '27')),
      row(`${curve}: até 28, mede 29`, byDay(own, '28'))
    )
    for (const wrong of [1, 2.5, 0.4]) {
      const both = joined(own, wrong)
      const told = both.flatMap((one) => one.both ?? [])
      if (both.length > 0) {
        lines.push(
          `${curve}: junta, busca vezes ${wrong} | ${both.length} | busca ${typical(both.map(({ live }) => live)).toFixed(2)} | juntas ${typical(told).toFixed(2)} em ${told.length} | discordam ${both.filter(({ isApart }) => isApart).length} | na faixa ${both.filter(({ isIn }) => isIn).length}, antes ${both.filter(({ wasIn }) => wasIn).length}`
        )
      }
    }
  }
  for (const { name, paid, app, curve } of boughtPieces()) {
    const said =
      typeof curve === 'string'
        ? curve
        : curve.is === 'value'
          ? `${curve.middle.toFixed(1)} (${curve.low.toFixed(1)} a ${curve.high.toFixed(1)}), ${curve.certainty}`
          : curve.why
    lines.push(`${name}: pago ${paid}, app ${app}, curva ${said}`)
  }
  return `${lines.join('\n')}\n`
}

export const written = (what: string): string =>
  what === 'starter' ? starterText(realPoints(), CURRENT_TRADE_LEAGUE) : measured()
