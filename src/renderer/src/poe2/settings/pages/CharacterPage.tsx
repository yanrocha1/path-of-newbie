import { FileDown, FlaskConical, FolderSearch, Shirt } from 'lucide-react'
import { KeptBuilds } from '../../bring/KeptBuilds'
import { BuildImport } from '../../build/BuildImport'
import { FoundBuilds, useFoundBuilds } from '../../build/FoundBuilds'
import { switchToImportedBuild, useBuild } from '../../build/current-build'
import { useBuildSource } from '../../build/build-source'
import { useShownCharacter } from '../../build/shown-character'
import { useText } from '../../i18n/use-text'
import { updatePreferences, usePoe2Preferences } from '../../preferences/preferences-store'
import { useShellPlace } from '../../shell/shell-place'
import { useCharacterLine } from '../character-line'
import { FollowSetting } from '../FollowSetting'
import { ToGameSetting } from '../ToGameSetting'
import { LiveSetting } from '../LiveSetting'
import { InUse } from '../InUse'
import { closeSettings } from '../settings-place'
import { Button } from '../../system/Button'
import { SettingGroup, SettingRow } from '../../system/Settings'

export function CharacterPage(): React.JSX.Element {
  const { t } = useText()
  const found = useFoundBuilds()
  const character = useShownCharacter()
  const line = useCharacterLine()
  const source = useBuildSource()
  const example = usePoe2Preferences((state) => state.character === 'example')
  const hasBuild = useBuild((state) => state.build !== null)
  return (
    <>
      <SettingGroup title={t('setCharacterNow')}>
        <SettingRow
          symbol={Shirt}
          name={character?.name ?? t('withoutCharacter')}
          text={
            character
              ? [line, example ? null : source].filter(Boolean).join(' · ')
              : t('bringBuildShort')
          }
        >
          {character ? (
            <>
              <InUse />
              <Button
                onClick={() => {
                  closeSettings()
                  useShellPlace.setState({ tab: 'build', view: 'tabs', chatting: false })
                }}
              >
                {t('setSeeBuild')}
              </Button>
            </>
          ) : null}
        </SettingRow>
        <SettingRow
          symbol={FlaskConical}
          name={t('useExample')}
          text={t('setExampleText')}
          id="settings-example"
          on={example}
          onChange={(on) => {
            if (!on && hasBuild) {
              switchToImportedBuild()
            } else {
              updatePreferences({ character: on ? 'example' : 'none' })
            }
          }}
        />
        <LiveSetting />
      </SettingGroup>
      <FollowSetting />
      <ToGameSetting />
      {found && found.length > 0 ? (
        <SettingGroup title={t('foundBuilds')}>
          <SettingRow
            symbol={FolderSearch}
            name={t('foundBuildsFrom')}
            text={t('foundBuildsHow')}
            below={<FoundBuilds builds={found} first={4} />}
          />
        </SettingGroup>
      ) : null}
      <KeptBuilds />
      <SettingGroup title={t('bringAnother')}>
        <SettingRow
          symbol={FileDown}
          name={t('setBringHow')}
          text={t('setBringText')}
          below={<BuildImport />}
        />
      </SettingGroup>
    </>
  )
}
