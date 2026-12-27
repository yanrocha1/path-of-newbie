import { STEP_LIMIT } from '../../../../shared/poe2/windows/glance'

const STEP =
  /^ {0,3}(?:[-*>#]+[ \t]+)*[*_]*(?:pr[óo]ximo passo|next step)[ \t]*(?::[*_]*|[*_]+[ \t]*:)[ \t]*(\S.*)$/i
const FENCE = /^ {0,3}(?:>[ \t]?)*[ \t]{0,3}(`{3,}|~{3,})(.*)$/
const ADDRESS = /(https?:\/\/[^\s<>]+)/

/** The words without their marks. An address may have the same signs, and keeps them. */
function plain(step: string): string {
  return step
    .split(ADDRESS)
    .map((piece, index) =>
      index % 2 === 1
        ? piece.replace(/[*`]+$/, '')
        : piece.replace(/[*`]+/g, '').replace(/(?<![\p{L}\p{N}])_+|_+(?![\p{L}\p{N}])/gu, '')
    )
    .join('')
    .trim()
}

/** The step the AI wrote as such, in a line of its own ("Próximo passo: …"), and the answer without
 *  that line, since the windows show it apart. Never guessed, nor taken from an example in code.
 *  One too long to be shown whole apart stays where it was. */
export function splitNextStep(answer: string): { step: string | null; rest: string } {
  const lines = answer.split('\n')
  let fence: string | null = null
  let found: { at: number; step: string } | null = null
  for (const [at, line] of lines.entries()) {
    const [, mark, after] = FENCE.exec(line) ?? []
    if (fence !== null) {
      if (mark?.startsWith(fence) && !after?.trim()) {
        fence = null
      }
      continue
    }
    if (mark) {
      fence = mark
      continue
    }
    const step = plain(STEP.exec(line)?.[1] ?? '')
    if (step) {
      found = { at, step }
    }
  }
  if (!found || found.step.length > STEP_LIMIT) {
    return { step: null, rest: answer }
  }
  const { at, step } = found
  lines[at] = ''
  return {
    // An address is not a sentence.
    step: ADDRESS.exec(step)?.index === 0 ? step : step.charAt(0).toUpperCase() + step.slice(1),
    rest: lines.join('\n').trim()
  }
}
