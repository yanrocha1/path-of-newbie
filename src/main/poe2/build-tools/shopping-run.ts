import type { BuildTool } from '../../../shared/poe2/build-tools'
import { stopSignal } from '../trade-tools/stop-signal'
import { markPiece, pickPiece } from './shopping-offers'
import { chooseSet } from './shopping-set'
import { planShopping, seeShopping } from './shopping-tools'
import type { ShoppingParts } from './shopping-words'
import { ToolRefused } from './tool-refused'

export type ShoppingTool = Extract<
  BuildTool,
  `${string}_shopping` | `${string}_piece` | 'choose_set'
>

const RUN: Readonly<
  Record<
    ShoppingTool,
    (parts: ShoppingParts, args: Record<string, unknown>, signal: AbortSignal) => Promise<string>
  >
> = {
  see_shopping: seeShopping,
  plan_shopping: planShopping,
  pick_piece: pickPiece,
  choose_set: chooseSet,
  mark_piece: markPiece
}

export const isShoppingTool = (tool: BuildTool | null): tool is ShoppingTool =>
  tool !== null && Object.hasOwn(RUN, tool)

export function shoppingTool(
  tool: ShoppingTool,
  parts: ShoppingParts | undefined,
  args: Record<string, unknown>,
  signal: AbortSignal
): Promise<string> {
  if (!parts) {
    throw new ToolRefused('The shopping list is not in this copy of the app.')
  }
  // What it asks of the trade site stops with it too.
  return stopSignal.run(signal, () => RUN[tool](parts, args, signal))
}
