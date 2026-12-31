import type { TradeQuery } from '../trade/trade-link'
import type { ImproveStep } from './index'

function upTo(level: number, search: TradeQuery): TradeQuery {
  const { req_filters: asked } = search.filters
  return asked?.filters.lvl
    ? {
        ...search,
        filters: {
          ...search.filters,
          req_filters: { ...asked, filters: { ...asked.filters, lvl: { max: level } } }
        }
      }
    : search
}

/** Steps found at another level, with what their searches find for the one of now. */
export const stepsAtLevel = (
  steps: readonly ImproveStep[],
  level: number | null
): readonly ImproveStep[] =>
  level === null
    ? steps
    : steps.map((step) =>
        'buy' in step
          ? { ...step, buy: { ...step.buy, search: upTo(level, step.buy.search) } }
          : step
      )
