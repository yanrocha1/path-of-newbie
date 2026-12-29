import { useState } from 'react'
import type { TextKey } from '../i18n/texts'
import { startBring } from '../bring/bring-store'
import { forgetImportError, switchToBuild, useBuild } from '../build/current-build'
import { showWeaponSet } from '../build/gear-view'
import { askInConversation } from '../chat/ask-in-conversation'
import { useCopiedItem } from '../copied-item/copied-item-store'
import { useText } from '../i18n/use-text'
import { useBuildToOpen, useLacksBuild, usePlayed } from '../live/played'
import { turnCopyOn } from '../live/play-beside'
import { PlayedChoices } from '../live/WhichBuild'
import { openTab } from '../shell/shell-place'
import { Button } from '../system/Button'
import { measureAgain } from '../wishes/wishes-in-turn'
import type { Standing } from './improve-state'
import type { Candidates } from './use-candidates'

export const NO_PIECE = {
  whose: ['improveWhose', 'improveWhoseText'],
  'other-character': ['improveOtherCharacter', 'improveOtherCharacterText'],
  'no-pieces': ['improveNoPieces', 'improveNoPiecesText'],
  'no-goal': ['improveNoGoal', 'improveNoGoalText'],
  reading: ['improveReading', 'improveReadingText'],
  failed: ['improveFailed', 'improveFailedText'],
  missing: ['improveMissingTitle', null],
  'not-all': ['improveNotAll', 'improveNotAllText'],
  'no-gain': ['improveNoGain', 'improveNoGainText'],
  'other-set': ['improveOtherSet', 'improveOtherSetText'],
  who: ['improveWho', 'improveWhoText'],
  'up-to-date': ['improveNothing', 'improveNothingText']
} as const satisfies Record<Exclude<Standing, 'gain'>, readonly [TextKey, TextKey | null]>

/** Another character is in the game: their build is opened from here, or brought. */
function OtherBuild(): React.JSX.Element | null {
  const { t } = useText()
  const match = useBuildToOpen()
  const lacks = useLacksBuild()
  const isReading = useBuild((state) => state.reading)
  const [failed, setFailed] = useState(false)
  const open = async (id: string): Promise<void> => {
    const isDone = await switchToBuild(id)
    forgetImportError()
    setFailed(!isDone)
  }
  return match ? (
    <>
      <Button kind="main" disabled={isReading} onClick={() => void open(match.id)}>
        {t('improveOpenBuild')}
      </Button>
      {failed ? <small role="alert">{t('switchFailed')}</small> : null}
    </>
  ) : lacks ? (
    <Button kind="main" onClick={startBring}>
      {t('improveBringBuild')}
    </Button>
  ) : null
}

/** The one thing to do while there is no piece to change. */
export function NextStep(props: {
  standing: Exclude<Standing, 'gain'>
  otherSet: Candidates['otherSet']
  withoutAi: boolean
  /** Some piece got no answer, and asking again may bring one. */
  isUnanswered: boolean
}): React.JSX.Element | null {
  const { standing, otherSet, withoutAi, isUnanswered } = props
  const { t } = useText()
  const who = usePlayed()
  // What is read with Ctrl+C is turned on here, or nothing would come of it.
  const isOff = useCopiedItem(({ state }) => state?.on === false)
  if (standing === 'whose') {
    return <PlayedChoices who={who} />
  }
  if (standing === 'other-character') {
    return <OtherBuild />
  }
  if (standing === 'no-pieces' || standing === 'missing') {
    return (
      <>
        {isOff ? (
          <Button kind="main" onClick={turnCopyOn}>
            {t('improveReadCopied')}
          </Button>
        ) : null}
        {withoutAi || standing === 'missing' ? null : (
          <Button symbol="chat" onClick={() => askInConversation(t('shopStartAsk'))}>
            {t('shopStart')}
          </Button>
        )}
      </>
    )
  }
  if (standing === 'failed' || standing === 'not-all') {
    return isUnanswered ? (
      <Button kind="main" onClick={measureAgain}>
        {t('improveAgain')}
      </Button>
    ) : null
  }
  if (standing === 'other-set' && otherSet) {
    return (
      <Button kind="main" onClick={() => showWeaponSet(otherSet)}>
        {t('improveSeeSet', { n: otherSet })}
      </Button>
    )
  }
  return standing === 'no-gain' || standing === 'up-to-date' || standing === 'who' ? (
    <Button kind="main" onClick={() => openTab('tree')}>
      {t('improveTree')}
    </Button>
  ) : null
}
