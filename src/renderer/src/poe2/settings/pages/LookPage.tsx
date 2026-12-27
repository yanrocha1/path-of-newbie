import { useState } from 'react'
import { ImageIcon, Minus, Plus, Sparkles, Type, ZoomIn } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { SettingsSegmentedControl } from '@/components/settings/form-controls/SettingsSegmentedControl'
import { SettingsGroup } from '@/components/settings/section-layout/SettingsGroup'
import {
  stepUIZoomLevel,
  UI_ZOOM_STEP,
  zoomLevelToPercent
} from '../../../../../shared/app-lifecycle/windows/ui-zoom-level'
import {
  ART_BY_CLASS,
  artFor,
  artName,
  artUrl,
  isArtId,
  type ArtChoice,
  type ArtId
} from '../../art/class-art'
import { useShownCharacter } from '../../build/shown-character'
import { useText } from '../../i18n/use-text'
import { useSystemCalm } from '../../motion/use-motion'
import {
  TEXT_SIZES,
  updatePreferences,
  usePoe2Preferences
} from '../../preferences/preferences-store'
import { TEXT_SIZE_NAMES } from '../../preferences/TextSizeChoice'
import { setAppSize } from '../app-size'
import { GamePicturesSetting } from '../GamePicturesSetting'
import { OptionRow, RowIcon } from '../rows'

const CLASS_IDS = Object.keys(ART_BY_CLASS).filter(isArtId)
const ALL_IDS: readonly ArtId[] = Object.entries(ART_BY_CLASS)
  .flatMap(([id, ascendancies]) => [id, ...ascendancies])
  .filter(isArtId)
/** Past this the window no longer fits common screens. */
const ZOOM_LIMIT = 2

function ZoomControl(): React.JSX.Element {
  const { t } = useText()
  const [level, setLevel] = useState(() => window.api.ui.getZoomLevel())
  const apply = (next: number): void => {
    setAppSize(next)
    setLevel(next)
  }
  return (
    <>
      <Button
        variant="outline-strong"
        size="icon-sm"
        aria-label={t('zoomOut')}
        disabled={level - UI_ZOOM_STEP < -ZOOM_LIMIT}
        onClick={() => apply(stepUIZoomLevel(level, 'out'))}
      >
        <Minus />
      </Button>
      <span className="w-12 text-center text-sm tabular-nums" role="status">
        {zoomLevelToPercent(level)}%
      </span>
      <Button
        variant="outline-strong"
        size="icon-sm"
        aria-label={t('zoomIn')}
        disabled={level + UI_ZOOM_STEP > ZOOM_LIMIT}
        onClick={() => apply(stepUIZoomLevel(level, 'in'))}
      >
        <Plus />
      </Button>
      {level === 0 ? null : (
        <Button variant="ghost" size="sm" onClick={() => apply(0)}>
          {t('setZoomReset')}
        </Button>
      )}
    </>
  )
}

/** The drawing behind the screens: follow the class, another one, or none. */
function ArtGroup(): React.JSX.Element {
  const { t } = useText()
  const { art, spoilers } = usePoe2Preferences()
  const own = artFor('class', useShownCharacter())
  const picked = art === 'class' || art === 'off' ? null : art
  // An ascendancy the player has not met yet is a surprise of the game.
  const offered = spoilers
    ? ALL_IDS
    : ALL_IDS.filter((id) => CLASS_IDS.includes(id) || id === own || id === picked)
  const shown = art === 'off' ? null : (picked ?? own)
  const url = shown && artUrl(shown)
  const mode = picked ? 'other' : art === 'off' ? 'off' : 'class'
  const change = (next: ArtChoice): void => updatePreferences({ art: next })
  return (
    <SettingsGroup title={t('artTitle')}>
      <OptionRow
        icon={<RowIcon icon={ImageIcon} />}
        label={t('setArtShow')}
        text={t(mode === 'class' ? (own ? 'setArtOwn' : 'setArtNone') : 'setArtText')}
      >
        <SettingsSegmentedControl
          ariaLabel={t('artTitle')}
          value={mode}
          options={[
            { value: 'class', label: t('setArtClass') },
            { value: 'other', label: t('setArtOther') },
            { value: 'off', label: t('setArtOff') }
          ]}
          onChange={(value) => change(value === 'other' ? (own ?? 'warrior') : value)}
        />
      </OptionRow>
      {picked ? (
        <OptionRow label={t('setArtWhich')}>
          <Select
            value={picked}
            onValueChange={(value) => {
              if (isArtId(value)) {
                change(value)
              }
            }}
          >
            <SelectTrigger size="sm" className="w-48" aria-label={t('setArtWhich')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper" align="end" className="max-h-80">
              {offered.map((id) => (
                <SelectItem key={id} value={id}>
                  {artName(id)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </OptionRow>
      ) : null}
      {url ? (
        <div data-settings-row="" className="py-3">
          <img
            src={url}
            alt=""
            className="ml-auto h-60 w-72 max-w-full rounded-lg border border-border object-cover object-right"
          />
        </div>
      ) : null}
    </SettingsGroup>
  )
}

function MotionGroup(): React.JSX.Element {
  const { t } = useText()
  const motion = usePoe2Preferences((state) => state.motion)
  const isCalm = useSystemCalm()
  return (
    <SettingsGroup title={t('setMotion')}>
      <OptionRow
        icon={<RowIcon icon={Sparkles} />}
        label={t('setMotionShow')}
        htmlFor="settings-motion"
        text={t(motion && isCalm ? 'setMotionSystem' : 'setMotionText')}
      >
        <Switch
          id="settings-motion"
          checked={motion}
          onCheckedChange={(checked) => updatePreferences({ motion: checked })}
        />
      </OptionRow>
    </SettingsGroup>
  )
}

export function LookPage(): React.JSX.Element {
  const { t } = useText()
  const textSize = usePoe2Preferences((state) => state.textSize)
  return (
    <>
      <SettingsGroup title={t('setSizes')}>
        <OptionRow
          icon={<RowIcon icon={Type} />}
          label={t('setChatText')}
          text={`${t('setChatTextText')} ${t('textSizeKeys')}`}
        >
          <SettingsSegmentedControl
            ariaLabel={t('setChatText')}
            value={textSize}
            options={TEXT_SIZES.map((value) => ({ value, label: t(TEXT_SIZE_NAMES[value]) }))}
            onChange={(value) => updatePreferences({ textSize: value })}
          />
        </OptionRow>
        <OptionRow icon={<RowIcon icon={ZoomIn} />} label={t('setZoom')} text={t('setZoomText')}>
          <ZoomControl />
        </OptionRow>
      </SettingsGroup>
      <GamePicturesSetting />
      <MotionGroup />
      <ArtGroup />
    </>
  )
}
