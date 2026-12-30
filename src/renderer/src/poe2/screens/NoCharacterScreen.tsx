import { startBring } from '../bring/bring-store'
import { BringWaiting } from '../bring/BringWaiting'
import { BringDrop, BringLink } from '../bring/BringForm'
import { GuideSteps } from '../bring/GuideSteps'
import { FoundBuilds, useFoundBuilds } from '../build/FoundBuilds'
import { focusQuestion } from '../chat/focus-question'
import { useText } from '../i18n/use-text'
import { useLiveConsent } from '../live/LiveConsent'
import { chooseGameFolder, useLive } from '../live/live-store'
import { folderMayHelp, liveWords } from '../live/live-words'
import { updatePreferences, usePoe2Preferences } from '../preferences/preferences-store'
import { Painting, titleParts } from '../setup/SetupScreen'
import { useShellPlace } from '../shell/shell-place'
import { ScreenTitle } from '../system/ScreenTitle'
import { SettingGroup, SettingOpen, SettingRow } from '../system/Settings'

/** The first thing to see without a build: how to bring one, or go on without it. */
export function NoCharacterScreen(): React.JSX.Element {
  const texts = useText()
  const { t } = texts
  const found = useFoundBuilds()
  const live = useLive(({ state }) => state)
  const aiLater = usePoe2Preferences((state) => state.aiLater)
  const isToPoint = live !== null && folderMayHelp(live)
  const consent = useLiveConsent()
  return (
    <div className="no-build">
      <Painting of="table" />
      <div className="bring-page">
        <ScreenTitle long overPicture {...titleParts(t('setupCharacter'))} />
        <section className="bring" aria-label={t('bringTalk')}>
          <BringWaiting kind="main" />
          <BringLink />
          <BringDrop />
          <GuideSteps />
          {found && found.length > 0 ? (
            <section className="found-builds">
              <h2>{t('foundBuilds')}</h2>
              <FoundBuilds builds={found} first={6} onFailed={startBring} />
            </section>
          ) : null}
          <SettingGroup title={t('otherWays')}>
            <SettingOpen
              symbol="overview"
              name={t('tryExample')}
              text={t('tryExampleText')}
              onOpen={() => updatePreferences({ character: 'example' })}
            />
            {aiLater ? null : (
              <SettingOpen
                symbol="chat"
                name={t('chatWithout')}
                text={t('chatWithoutText')}
                onOpen={() => {
                  useShellPlace.setState({ chatting: true })
                  focusQuestion()
                }}
              />
            )}
            {live?.on && !isToPoint ? (
              <SettingRow symbol="tree" name={t('liveTitle')} text={liveWords(texts, live)} />
            ) : live ? (
              <SettingOpen
                symbol="tree"
                name={t(isToPoint ? 'liveChooseFolder' : 'liveTitle')}
                text={live.on ? liveWords(texts, live) : t('liveIntroText')}
                onOpen={live.on ? () => void chooseGameFolder() : consent}
              />
            ) : null}
          </SettingGroup>
        </section>
      </div>
    </div>
  )
}
