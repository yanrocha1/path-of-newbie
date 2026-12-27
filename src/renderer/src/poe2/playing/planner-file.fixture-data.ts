// The invented file of the game's planner, as big as those of the guides, for the pictures of the app.
import { summariseBuild } from '../../../../shared/poe2/build/build-summary'
import { savedSelection } from '../../../../shared/poe2/build/build-view'
import type { Poe2Build } from '../../../../shared/poe2/build'
import { NO_PIECES, type OwnPieces } from '../../../../shared/poe2/live'
import type { Poe2CompactTree } from '../../../../shared/poe2/tree'
import bigBuild from '../build/big-planner-build.fixture-data.json'
import { useBuild } from '../build/current-build'
import { useOwnPieces } from '../live/own-pieces-store'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { prepare, type Story } from './pretend-app.fixture-data'
import { pretendAlso } from './pretend-main.fixture-data'

const BUILD = bigBuild as unknown as Poe2Build

export function showPlanner(story: Story, pieces: OwnPieces = NO_PIECES): void {
  prepare({ card: null, canFollow: true, ...story })
  pretendAlso({
    poe2Build: { getCurrent: async () => BUILD },
    poe2Live: { getPieces: async () => pieces },
    poe2Engine: {
      getTreeData: async () =>
        (await import('../../../../../resources/poe2-trees/1_0.json'))
          .default as unknown as Poe2CompactTree
    }
  })
  useOwnPieces.setState({ pieces })
  const told = summariseBuild(BUILD)
  usePoe2Preferences.setState({ build: told.key })
  useBuild.setState({ build: BUILD, told, selection: savedSelection(BUILD), loaded: true })
}
