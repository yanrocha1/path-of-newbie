import { useEffect } from 'react'
import { useBuild } from '../build/current-build'
import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useDialog } from '../shell/dialog'
import { ToGameDialog } from './ToGameDialog'
import { lookAgain, useToGame } from './to-game-store'
import '../styles/poe2-to-game.css'

/** The way of the build into the game. It says when the file written before is of an older build. */
export function ToGameButton(): React.JSX.Element | null {
  const { t } = useText()
  const { open } = useDialog()
  const isBuild = usePoe2Preferences((state) => state.character === 'build')
  const hasBuild = useBuild((state) => state.build !== null)
  const look = useToGame((state) => state.look)
  useEffect(() => {
    // watch-to-game.ts sees the build change; the file, only who looks at it again.
    void lookAgain()
  }, [])
  return look && isBuild && hasBuild ? (
    <button
      type="button"
      className="to-game-open"
      onClick={() => open({ title: t('toGame'), body: <ToGameDialog /> })}
    >
      {t(look.written ? (look.written.isOld ? 'toGameUpdate' : 'toGameThere') : 'toGame')}
    </button>
  ) : null
}
