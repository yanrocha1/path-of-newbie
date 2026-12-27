import type { JudgedCopy } from './copied-result'

/** A build saved again and again would otherwise keep the item being measured for ever. */
const MOST_TRIES = 5

/** Measured again when the build changed meanwhile. */
export async function judgedWhole(
  measure: () => Promise<JudgedCopy>,
  signal: AbortSignal
): Promise<JudgedCopy> {
  let judged: JudgedCopy = { reading: { status: 'not-calculated', reason: 'build-changed' } }
  for (let tries = 0; tries < MOST_TRIES && !signal.aborted; tries += 1) {
    judged = await measure()
    const { reading, why, worn } = judged
    if (why || worn || reading?.status !== 'not-calculated' || reading.reason !== 'build-changed') {
      break
    }
  }
  return judged
}
