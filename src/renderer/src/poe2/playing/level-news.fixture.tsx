// The Playing tab with what the last levels of an invented character changed.
import { phasesOf } from '../../../../shared/poe2/build/phases'
import type { Poe2Build } from '../../../../shared/poe2/build'
import type { LevelNews } from '../../../../shared/poe2/live/level-news'
import { defineFixture } from '../../component-fixtures/component-fixture'
import bigBuild from '../build/big-planner-build.fixture-data.json'
import { Poe2Shell } from '../shell/Poe2Shell'
import { ONE_LEVEL, tellLevel } from './level-news.fixture-data'
import { showPlanner } from './planner-file.fixture-data'
import { Full, pause, type Story } from './pretend-app.fixture-data'

const WAY = bigBuild.source.plan.points
  .filter(({ ofAscendancy }) => !ofAscendancy)
  .map(({ node }) => node)

/** Four levels with the app closed, up to a new stage of the build. */
const SEVERAL: Omit<LevelNews, 'of'> = {
  level: 35,
  after: 31,
  point: true,
  stage: phasesOf(bigBuild as unknown as Poe2Build)[1]!.key,
  skills: [
    ...ONE_LEVEL.skills,
    { name: 'Comet', isNew: true, level: 9, supports: [{ name: 'Pierce III', instead: null }] }
  ]
}

const at = (story: Story, news: Omit<LevelNews, 'of'> | null, level = news?.level ?? 22) => {
  const show = (): void => {
    showPlanner({ canFollow: false, ...story })
    tellLevel(news, level, WAY.slice(0, level - 2))
  }
  return defineFixture({
    setup: show,
    interact: async () => {
      // The shell looks for the saved files first, and here there are none.
      await pause()
      show()
      await pause()
      await pause()
    },
    render: () => (
      <Full>
        <Poe2Shell />
      </Full>
    )
  })
}

export const oneLevel = at({ tab: 'playing' }, ONE_LEVEL)
export const oneLevelEnglish = at({ tab: 'playing', language: 'en' }, ONE_LEVEL)
export const severalLevels = at({ tab: 'playing' }, SEVERAL)
export const onlyThePoint = at({ tab: 'playing' }, { ...ONE_LEVEL, skills: [] })
export const nothingChanged = at({ tab: 'playing' }, null)
