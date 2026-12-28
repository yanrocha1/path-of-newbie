import { FileDown, FlaskConical, FolderSearch, Shirt } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { SettingsGroup } from '@/components/settings/section-layout/SettingsGroup'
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
import { OptionRow, RowIcon } from '../rows'
import { LiveSetting } from '../LiveSetting'
import { closeSettings } from '../settings-place'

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
      <SettingsGroup title={t('setCharacterNow')}>
        <OptionRow
          icon={<RowIcon icon={Shirt} />}
          label={character?.name ?? t('withoutCharacter')}
          text={
            character
              ? [line, example ? null : source].filter(Boolean).join(' · ')
              : t('bringBuildShort')
          }
        >
          {character ? (
            <>
              <Badge>{t('setInUse')}</Badge>
              <Button
                variant="outline-strong"
                size="sm"
                onClick={() => {
                  closeSettings()
                  useShellPlace.setState({ tab: 'build', view: 'tabs', chatting: false })
                }}
              >
                {t('setSeeBuild')}
              </Button>
            </>
          ) : null}
        </OptionRow>
        <OptionRow
          icon={<RowIcon icon={FlaskConical} />}
          label={t('useExample')}
          htmlFor="settings-example"
          text={t('setExampleText')}
        >
          <Switch
            id="settings-example"
            checked={example}
            onCheckedChange={(on) => {
              if (!on && hasBuild) {
                switchToImportedBuild()
              } else {
                updatePreferences({ character: on ? 'example' : 'none' })
              }
            }}
          />
        </OptionRow>
        <LiveSetting />
      </SettingsGroup>
      <FollowSetting />
      <ToGameSetting />
      {found && found.length > 0 ? (
        <SettingsGroup title={t('foundBuilds')}>
          <OptionRow
            icon={<RowIcon icon={FolderSearch} />}
            label={t('foundBuildsFrom')}
            text={t('foundBuildsHow')}
            below
          >
            <div className="poe2 settings-inset">
              <FoundBuilds builds={found} first={4} />
            </div>
          </OptionRow>
        </SettingsGroup>
      ) : null}
      <KeptBuilds />
      <SettingsGroup title={t('bringAnother')}>
        <OptionRow
          icon={<RowIcon icon={FileDown} />}
          label={t('setBringHow')}
          text={t('setBringText')}
          below
        >
          <div className="poe2 settings-inset">
            <BuildImport />
          </div>
        </OptionRow>
      </SettingsGroup>
    </>
  )
}
