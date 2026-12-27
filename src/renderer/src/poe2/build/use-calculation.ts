import { useEffect } from 'react'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { calculate, forgetCalculated } from './calculated'
import { useBuild } from './current-build'

/** Keeps the numbers on the screen those of the stage on the screen. */
export function useCalculation(): void {
  const isBuild = usePoe2Preferences((state) => state.character === 'build')
  const build = useBuild((state) => state.build)
  const key = useBuild((state) => state.told?.key)
  const selection = useBuild((state) => state.selection)
  useEffect(() => {
    if (isBuild && build && key && selection) {
      void calculate(key, build, selection)
    } else {
      forgetCalculated()
    }
  }, [isBuild, build, key, selection])
}
