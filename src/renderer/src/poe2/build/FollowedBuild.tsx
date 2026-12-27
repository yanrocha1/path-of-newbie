import { useEffect } from 'react'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useIsAnswering } from '../windows/shown-chat'
import { useBuild } from './current-build'
import { loadFollowed, takeFollowed, toldFollowed, useFollowed } from './followed-build'

/** The next message of a line begins right after an answer ends: it still belongs to it. */
const AFTER_ANSWER_MS = 400

/** Takes the build of the followed file when it is saved. An answer being written ends with the
 *  build it began with, and swaps the file does not have wait for the person. */
export function FollowedBuild(): null {
  const news = useFollowed(({ state }) => state?.news ?? null)
  const failed = useFollowed((all) => all.failed)
  const busy = useFollowed((all) => all.busy)
  const isShown = usePoe2Preferences((state) => state.character === 'build')
  const loaded = useBuild((state) => state.loaded && !state.reading)
  const answering = useIsAnswering()
  useEffect(() => {
    const stop = window.api.poe2Follow.onChanged(toldFollowed)
    void loadFollowed()
    return stop
  }, [])
  const ready =
    news !== null && news.ask === null && isShown && loaded && !answering && !failed && !busy
      ? news.id
      : null
  useEffect(() => {
    if (ready === null) {
      return
    }
    const timer = setTimeout(() => void takeFollowed(ready), AFTER_ANSWER_MS)
    return () => clearTimeout(timer)
  }, [ready])
  return null
}
