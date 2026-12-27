import { useEffect } from 'react'
import { useBuild } from '../build/current-build'
import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useDialog } from '../shell/dialog'
import { ToGameDialog } from './ToGameDialog'
import { forgetLook, lookAgain, useToGame } from './to-game-store'
import '../styles/poe2-to-game.css'

/** The way of the build into the game. It says when the file written before is of an older build, and
 *  writes nothing by itself. */
export function ToGameButton(): React.JSX.Element | null {
  const { t } = useText()
  const { open } = useDialog()
  const isBuild = usePoe2Preferences((state) => state.character === 'build')
  const build = useBuild((state) => state.build)
  const look = useToGame((state) => state.look)
  useEffect(() => {
    if (!isBuild || !build) {
      return
    }
    void lookAgain()
    return forgetLook
  }, [isBuild, build])
  return look ? (
    <button
      type="button"
      className="to-game-open"
      onClick={() => open({ title: t('toGame'), body: <ToGameDialog /> })}
    >
      {t(look.written?.isOld ? 'toGameUpdate' : 'toGame')}
    </button>
  ) : null
}
