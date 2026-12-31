import type { ImproveState, Poe2ImproveApi } from '../../../../shared/poe2/improve'

/** Main answering the same to every ask. */
export const improveSaying = (state: ImproveState): Poe2ImproveApi => ({
  start: async () => state,
  stop: async () => state,
  get: async () => state,
  onChanged: () => () => {}
})
/** The tab What to improve, with no list and nothing found. */
export const pretendShop = {
  poe2Improve: improveSaying({ status: 'none' }),
  poe2Shopping: { get: async () => null, mark: async () => null, onChanged: () => () => {} }
}
