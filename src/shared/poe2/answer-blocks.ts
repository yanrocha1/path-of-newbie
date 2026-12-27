import { readAtlasBlock } from './atlas/atlas-block'
import { readSwapBlock, type WrittenSwap } from './swap/swap-block'

// An answer can propose Atlas steps and a swap at once. Each has its block and its card.

export type AnswerBlocks = {
  /** The answer without either block, whole or still arriving. */
  readonly text: string
  readonly swap: WrittenSwap | null
  /** As `readAtlasBlock` gives it: undefined without one, null when it cannot be used. */
  readonly atlasSteps: unknown
  /** The answer was interrupted inside the Atlas block; the swap says it in its own reason. */
  readonly isAtlasCut: boolean
}

export function readAnswerBlocks(answer: string, arriving = false, stopped = false): AnswerBlocks {
  const { text: withoutSwap, swap } = readSwapBlock(answer, arriving, stopped)
  const { text, suggestion, isCut } = readAtlasBlock(withoutSwap, arriving, stopped)
  return { text, swap, atlasSteps: suggestion, isAtlasCut: isCut === true }
}

export function withoutAnswerBlocks(answer: string, stopped = false): string {
  return readAnswerBlocks(answer, false, stopped).text
}
