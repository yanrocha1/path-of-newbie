import type { Poe2UseBuildApi } from '../../../../shared/poe2/use-build'

const gone = async () => ({ ok: false, reason: 'gone' }) as const

/** Of the made up answers in `pretend-main.fixture-data.ts`. */
export const pretendUseBuild: Poe2UseBuildApi = {
  get: async () => null,
  use: gone,
  goBack: gone,
  moves: async () => [],
  moved: async () => {},
  onChanged: () => () => {}
}
