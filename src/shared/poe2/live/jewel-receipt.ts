import { isUseId } from '../use-build'

/** What the AI did with a jewel, or asked to, as the conversation tells it. */
export type JewelReceipt = {
  readonly id: string
  readonly to: 'place' | 'take_out'
  /** The game's own name of the jewel or of its base. */
  readonly name: string
  /** Done at once; if not, it waited for the person's yes. */
  readonly isDone: boolean
}

export const jewelReceipt = ({ id, to, name, isDone }: JewelReceipt): string =>
  `[jewel change] ${id} ${isDone ? 'done' : 'asked'} ${to} ${encodeURIComponent(name)}`

export function jewelChangeIn(output: string): JewelReceipt | null {
  const [, id, state, to, written = ''] =
    /\[jewel change\] ([0-9a-f-]{36}) (done|asked) (place|take_out) ([\w%.~!*'()-]{1,240})/.exec(
      output
    ) ?? []
  try {
    return isUseId(id) && (to === 'place' || to === 'take_out')
      ? { id, to, name: decodeURIComponent(written), isDone: state === 'done' }
      : null
  } catch {
    return null
  }
}
