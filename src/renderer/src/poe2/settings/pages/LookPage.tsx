import { ImageIcon, Sparkles, Type, ZoomIn } from 'lucide-react'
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
import { APP_SIZES, stepAppSize, useAppSize } from '../app-size'
import { GamePicturesSetting } from '../GamePicturesSetting'
import { Button, IconButton } from '../../system/Button'
import { Choice } from '../../system/Choice'
import { Pick } from '../../system/Pick'
import { SettingGroup, SettingNote, SettingRow } from '../../system/Settings'

const CLASS_IDS = Object.keys(ART_BY_CLASS).filter(isArtId)
const ALL_IDS: readonly ArtId[] = Object.entries(ART_BY_CLASS)
  .flatMap(([id, ascendancies]) => [id, ...ascendancies])
  .filter(isArtId)

/** The whole app, by the same steps as Ctrl with + and -. */
function SizeControl(): React.JSX.Element {
  const { t } = useText()
  const size = useAppSize()
  return (
    <>
      <IconButton
        raised
        symbol="less"
        name={t('zoomOut')}
        disabled={size <= APP_SIZES.least}
        onClick={() => stepAppSize('out')}
      />
      <span className="settings-size" role="status">
        {size}%
      </span>
      <IconButton
        raised
        symbol="new"
        name={t('zoomIn')}
        disabled={size >= APP_SIZES.most}
        onClick={() => stepAppSize('in')}
      />
      {size === 100 ? null : (
        <Button kind="word" onClick={() => stepAppSize('reset')}>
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
    <SettingGroup title={t('artTitle')}>
      <SettingRow
        symbol={ImageIcon}
        name={t('setArtShow')}
        text={t(mode === 'class' ? (own ? 'setArtOwn' : 'setArtNone') : 'setArtText')}
      >
        <Choice
          label={t('artTitle')}
          value={mode}
          options={[
            { value: 'class', name: t('setArtClass') },
            { value: 'other', name: t('setArtOther') },
            { value: 'off', name: t('setArtOff') }
          ]}
          onChange={(value) => change(value === 'other' ? (own ?? 'warrior') : value)}
        />
      </SettingRow>
      {picked ? (
        <SettingRow name={t('setArtWhich')}>
          <Pick
            label={t('setArtWhich')}
            value={picked}
            onChange={change}
            options={offered.map((id) => ({ value: id, name: artName(id) }))}
          />
        </SettingRow>
      ) : null}
      {url ? (
        <SettingNote>
          <img className="settings-art" src={url} alt="" />
        </SettingNote>
      ) : null}
    </SettingGroup>
  )
}

function MotionGroup(): React.JSX.Element {
  const { t } = useText()
  const motion = usePoe2Preferences((state) => state.motion)
  const isCalm = useSystemCalm()
  return (
    <SettingGroup title={t('setMotion')}>
      <SettingRow
        symbol={Sparkles}
        name={t('setMotionShow')}
        text={t(motion && isCalm ? 'setMotionSystem' : 'setMotionText')}
        id="settings-motion"
        on={motion}
        onChange={(checked) => updatePreferences({ motion: checked })}
      />
    </SettingGroup>
  )
}

export function LookPage(): React.JSX.Element {
  const { t } = useText()
  const textSize = usePoe2Preferences((state) => state.textSize)
  return (
    <>
      <SettingGroup title={t('setSizes')}>
        <SettingRow symbol={Type} name={t('setChatText')} text={t('setChatTextText')}>
          <Choice
            label={t('setChatText')}
            value={textSize}
            options={TEXT_SIZES.map((value) => ({ value, name: t(TEXT_SIZE_NAMES[value]) }))}
            onChange={(value) => updatePreferences({ textSize: value })}
          />
        </SettingRow>
        <SettingRow
          symbol={ZoomIn}
          name={t('setZoom')}
          text={`${t('setZoomText')} ${t('textSizeKeys')}`}
        >
          <SizeControl />
        </SettingRow>
      </SettingGroup>
      <GamePicturesSetting />
      <MotionGroup />
      <ArtGroup />
    </>
  )
}
