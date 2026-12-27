import type { PlanSuggestion } from '../plan/plan-suggestion'
import { shownOfLast, SWAP_BLOCK } from './swap-block-start'
import { SwapReader, withoutEnd } from './swap-reader'
import type { SwapSuggestion } from './swap-suggestion'
import { writtenSwap } from './written-swap'

export type WrittenSwap =
  | { readonly ok: true; readonly suggestion: SwapSuggestion | PlanSuggestion }
  | { readonly ok: false; readonly reason: 'unreadable' | 'many' | 'cut' }

export type SwapInAnswer = {
  /** The answer without the block, which the person never sees. */
  readonly text: string
  readonly swap: WrittenSwap | null
}

function read(bodies: readonly string[]): WrittenSwap | null {
  const different = new Set(bodies.map((body) => body.trim()))
  const [body] = different
  if (body === undefined) {
    return null
  }
  if (different.size > 1) {
    return { ok: false, reason: 'many' }
  }
  const suggestion = writtenSwap(body)
  return suggestion ? { ok: true, suggestion } : { ok: false, reason: 'unreadable' }
}

/** Takes the swap out of an answer. Everything in it is untrusted: a bad block is hidden too, and a
 *  block quoted or written inside other code is only those words. `stopped`: it was interrupted. */
export function readSwapBlock(source: string, arriving = false, stopped = false): SwapInAnswer {
  const how = arriving ? 'arriving' : stopped ? 'stopped' : 'finished'
  const last = withoutEnd(source.slice(source.lastIndexOf('\n') + 1))
  if (
    !arriving &&
    !source.toLowerCase().includes(SWAP_BLOCK) &&
    shownOfLast(last, how, true) === null
  ) {
    return { text: source, swap: null }
  }
  const { kept, isHeld } = new SwapReader(source, how)
  const bodies: string[] = []
  const cut: string[] = []
  const shown: string[] = []
  for (const part of kept) {
    if (typeof part === 'string') {
      shown.push(part)
    } else if (part.isQuoted()) {
      // Someone else's words: they stay in sight.
      shown.push(...part.lines)
    } else {
      shown.push(...(part.before.trim() ? [part.before.trimEnd()] : []))
      ;(part.isCut ? cut : bodies).push(part.body)
    }
  }
  const text = shown.join('\n')
  // Without the line ends that a block's start would take back.
  return arriving
    ? { text: text.replace(/\n+$/, ''), swap: null }
    : {
        text: bodies.length + cut.length > 0 || isHeld ? text.trimEnd() : text,
        swap:
          stopped && bodies.length === 0 && cut.length > 0
            ? { ok: false, reason: 'cut' }
            : read(bodies.length > 0 ? bodies : cut)
      }
}

export function withoutSwapBlock(source: string): string {
  return readSwapBlock(source).text
}
