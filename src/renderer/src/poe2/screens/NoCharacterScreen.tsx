import { importBuild, useBuild } from '../build/current-build'
import { FoundBuilds, useFoundBuilds } from '../build/FoundBuilds'
import { useText } from '../i18n/use-text'
import { useLiveConsent } from '../live/LiveConsent'
import { chooseGameFolder, useLive } from '../live/live-store'
import { folderMayHelp, liveWords } from '../live/live-words'
import { updatePreferences } from '../preferences/preferences-store'
import { Icon } from '../shell/Icon'
import { useShellPlace } from '../shell/shell-place'
import { TABS } from '../shell/tabs'
import { focusQuestion } from '../chat/focus-question'
import { IntroScreen, PanelRow, RuledTitle } from './Panel'
import type { ScreenProps } from './screen-parts'

const ART = { className: 'Witch' }

/** The first thing to see without a build: how to bring one, or go on without it. */
export function NoCharacterScreen({ onSetup }: ScreenProps): React.JSX.Element {
  const texts = useText()
  const { t } = texts
  const tab = useShellPlace((state) => state.tab)
  const reading = useBuild((state) => state.reading)
  const found = useFoundBuilds()
  const live = useLive(({ state }) => state)
  const isToPoint = live !== null && folderMayHelp(live)
  const consent = useLiveConsent()
  const chooseFile = async (): Promise<void> => {
    if (!(await importBuild()) && useBuild.getState().error) {
      // The setup step says what went wrong and offers the other ways.
      onSetup('character')
    }
  }
  return (
    <IntroScreen
      art={ART}
      label={t(TABS.find(({ id }) => id === tab)!.label)}
      heading={t('bringBuild')}
      text={t('bringBuildText')}
      action={{
        label: t(reading ? 'readingBuild' : 'pasteGuide'),
        icon: 'arrow',
        run: () => {
          onSetup('character')
          focusQuestion()
        },
        disabled: reading
      }}
    >
      {found && found.length > 0 ? (
        <div className="found-builds">
          <RuledTitle end={t('foundBuildsHow')}>{t('foundBuilds')}</RuledTitle>
          <FoundBuilds builds={found} first={6} onFailed={() => onSetup('character')} />
        </div>
      ) : null}
      <RuledTitle>{t('otherWays')}</RuledTitle>
      <div className="panel-grid">
        <PanelRow
          icon={<Icon name="download" size={26} />}
          title={t('bringHaveFile')}
          text={t('haveFileText')}
          end="arrow"
          onPress={() => void chooseFile()}
        />
        <PanelRow
          icon={<Icon name="overview" size={26} />}
          title={t('tryExample')}
          text={t('tryExampleText')}
          end="arrow"
          onPress={() => updatePreferences({ character: 'example' })}
        />
        <PanelRow
          icon={<Icon name="chat" size={26} />}
          title={t('chatWithout')}
          text={t('chatWithoutText')}
          end="arrow"
          onPress={() => {
            useShellPlace.setState({ chatting: true })
            focusQuestion()
          }}
        />
        {live ? (
          <PanelRow
            icon={<Icon name="tree" size={26} />}
            title={t(isToPoint ? 'liveChooseFolder' : 'liveTitle')}
            text={live.on ? liveWords(texts, live) : t('liveIntroText')}
            {...(live.on && !isToPoint
              ? {}
              : {
                  end: 'arrow' as const,
                  onPress: live.on ? () => void chooseGameFolder() : consent
                })}
          />
        ) : null}
      </div>
    </IntroScreen>
  )
}
