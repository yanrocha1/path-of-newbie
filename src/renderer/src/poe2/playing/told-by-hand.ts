import { savedSelection } from '../../../../shared/poe2/build/build-view'
import { correctPoints, useLive as useLog } from '../live/live-store'
import { pointsSpent } from './count-points'
import { useLive } from './live-character'
import { showStage, type Path } from './path-of-build'

/** The first points may never be told by the game: until it does, the marked ones wait there too. */
export function tellByHand({ owner, data, build, live }: Path): void {
  const { state } = useLog.getState()
  if (state?.on && !state.character && data) {
    const taken = useLive.getState().byHand[owner]?.taken
    void correctPoints(taken ? pointsSpent(data, taken, build, live.level) : null)
  }
}

/** With nothing marked any more, the stage is again the one the build was saved in. */
export function backToTheFile(owner: string, build: Path['build']): void {
  const marked = useLive.getState().byHand[owner]
  if (!marked || (marked.level === null && marked.taken === null)) {
    showStage(savedSelection(build))
  }
}
