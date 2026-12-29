import { useAccount } from '../chat/use-account'
import { useText } from '../i18n/use-text'
import { aiById } from '../ai/ai-registry'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { Painting, titleParts } from '../setup/SetupScreen'
import { openTab, useShellPlace } from '../shell/shell-place'
import { ScreenTitle } from '../system/ScreenTitle'
import { BringPlace } from './BringPlace'
import { useBring } from './bring-state'

function OpenScreen(): React.JSX.Element {
  const { t } = useText()
  const { ai, aiLater } = usePoe2Preferences()
  const account = useAccount(aiById(ai))
  return (
    <div className="bring-screen">
      <Painting of="table" />
      <div className="bring-page">
        <ScreenTitle long overPicture {...titleParts(t('setupCharacter'))} />
        <BringPlace
          hasAi={!account.blocked && !(aiLater && !(account.installed && account.signedIn))}
          onAsked={() => useShellPlace.setState({ chatting: true })}
          onSee={() => openTab('build')}
        />
      </div>
    </div>
  )
}

/** Over the tabs and the conversation, which wait as they were. */
export function BringScreen(): React.JSX.Element | null {
  const isOpen = useBring((state) => state.open)
  const isHere = useShellPlace((state) => state.bringing)
  return isOpen && isHere ? <OpenScreen /> : null
}
