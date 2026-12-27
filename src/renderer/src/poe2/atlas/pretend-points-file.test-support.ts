import { vi } from 'vitest'
import { readAtlasPointsText } from '../../../../shared/poe2/atlas/atlas-points-text'
import { useAtlasData } from './atlas-data'
import { textsOfFile } from './atlas-kept-texts'
import { NO_POINTS, pointsIn } from './atlas-points'
import { useAtlasStore } from './atlas-store'

/** The file main keeps, with the same check of what is written. */
export const pointsFile = { text: null as string | null, isFull: false, hasDamaged: false }

export const pretendAtlasApi = {
  readPoints: vi.fn(async () => ({ text: pointsFile.text, hasDamaged: pointsFile.hasDamaged })),
  keepPoints: vi.fn(async (text: string, _forgetting: boolean) => {
    if (pointsFile.isFull) {
      throw new Error('full')
    }
    pointsFile.text = readAtlasPointsText(text)
  })
}

/** An empty file, already read. Whoever replaces `window.api` does it before. */
export function pretendPointsFile(): void {
  pointsFile.text = null
  pointsFile.isFull = false
  pointsFile.hasDamaged = false
  if (typeof window === 'undefined') {
    vi.stubGlobal('window', {})
  }
  Object.assign(window, { api: { ...window.api, poe2Atlas: pretendAtlasApi } })
  useAtlasStore.setState({ ...NO_POINTS, saved: true, hasDamaged: false })
  useAtlasData.setState({ pointsRead: true, both: null })
}

/** As when the app opens again: only what is in the file is there. */
export function openPointsAgain(): void {
  const points = pointsIn(pointsFile.text) ?? NO_POINTS
  const { atlas } = useAtlasData.getState()
  const atlases = atlas ? textsOfFile(points.atlases, atlas) : points.atlases
  useAtlasStore.setState({ ...points, atlases, saved: true })
}
