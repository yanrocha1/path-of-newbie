import { create } from 'zustand'
import { marksOf, readGemMarks, withMark, type GemMarks } from '../../../../shared/poe2/gem-order'
import { useLive as useLog } from '../live/live-store'
import { useLive } from '../playing/live-character'

const KEY = 'poe2.gem-marks.v1'
/** The marks of the example are of nobody's build: they are kept apart by this name. */
export const EXAMPLE_OWNER = 'example'

function read(): GemMarks {
  try {
    return readGemMarks(localStorage.getItem(KEY))
  } catch {
    return {}
  }
}

const isKnown = ({ game }: Pick<ReturnType<typeof useLive.getState>, 'game'>): boolean =>
  game !== null && game.elsewhere !== true

/** The supports the person said are already in place. */
export const useGemMarks = create<{ marks: GemMarks }>(() => ({ marks: read() }))

/** The character the game tells of; null while nobody knows, or when it plays another build. */
export const whoPlays = (): string | null =>
  isKnown(useLive.getState()) ? (useLog.getState().state?.characters[0]?.id ?? null) : null

export function useWhoPlays(): string | null {
  const isHere = useLive(isKnown)
  const id = useLog(({ state }) => state?.characters[0]?.id ?? null)
  return isHere ? id : null
}

/** One click puts the mark; one more takes it back. */
export function toggleGemMark(build: string, key: string): void {
  const marks = withMark(useGemMarks.getState().marks, {
    build,
    who: build === EXAMPLE_OWNER ? null : whoPlays(),
    key
  })
  useGemMarks.setState({ marks })
  try {
    localStorage.setItem(KEY, JSON.stringify(marks))
  } catch (error) {
    console.error('[poe2] the mark of the support was not kept', error)
  }
}

export const placedIn = (marks: GemMarks, build: string, who: string | null): ReadonlySet<string> =>
  new Set(marksOf(marks, build, who))

export function forgetGemMarks(): void {
  useGemMarks.setState({ marks: {} })
  localStorage.removeItem(KEY)
}
