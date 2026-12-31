import { useMemo } from 'react'
import { OVER_SIZE, placeBesideCursor } from '../../../../shared/poe2/windows/over-place'
import {
  placeColumn,
  placeWhole,
  type CopyOpens,
  type WholeView
} from '../../../../shared/poe2/windows/whole'
import { Over } from '../glance/OverView'
import { WholeItem } from '../glance/WholeItem'
import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { linesIn, SEARCHED_CARD, SIMPLE_CARD } from './example-copy'
import { cursorIn, GameScene } from './GameScene'

const GAME = { x: 0, y: 0, width: 1920, height: 1080 }
const CURSOR = cursorIn(GAME)
const nothing = (): void => {}

function Version({ opens }: { opens: CopyOpens }): React.JSX.Element {
  const texts = useText()
  const { language } = usePoe2Preferences()
  const whole = useMemo(
    (): WholeView | null =>
      opens === 'card'
        ? null
        : {
            form: opens,
            at: opens === 'column' ? placeColumn(GAME) : placeWhole(CURSOR, GAME),
            shortcut: '',
            card: SEARCHED_CARD,
            // With one the app does not know, the value would only be from there up.
            lines: linesIn(language).filter(({ cannot }) => !cannot),
            unsought: null
          },
    [opens, language]
  )
  if (!whole) {
    const { x, y, width, height } = placeBesideCursor(CURSOR, GAME, OVER_SIZE)
    return (
      <div
        className="poe2 over-view"
        style={{ position: 'absolute', left: x, top: y, width, height }}
      >
        <Over card={SIMPLE_CARD} texts={texts} />
      </div>
    )
  }
  return (
    <div className="poe2 whole-view" data-form={whole.form}>
      <WholeItem whole={whole} texts={texts} act={nothing} />
    </div>
  )
}

/** The version itself, with an invented item, in its place over the game: nothing of it is pressed. */
export function VersionPreview({ opens }: { opens: CopyOpens }): React.JSX.Element {
  return (
    <div className="version-preview" aria-hidden="true" inert>
      <GameScene game={GAME} texts={useText()}>
        <Version opens={opens} />
      </GameScene>
    </div>
  )
}
