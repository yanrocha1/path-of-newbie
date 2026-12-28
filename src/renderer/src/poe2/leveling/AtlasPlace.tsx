import { AtlasTab } from '../atlas/AtlasTab'
import { useText } from '../i18n/use-text'
import { Icon } from '../shell/Icon'
import { showAtlasPart, useAtlasPart } from './atlas-part'
import { LevelingTab } from './LevelingTab'

/** After the campaign the road goes on inside the Atlas, with every act still there to see again. The
 *  map is a whole screen and has the way to the road among the rest it can do. */
export function AtlasPlace(): React.JSX.Element {
  const { t } = useText()
  const part = useAtlasPart((state) => state.part)
  if (part === 'map') {
    return <AtlasTab />
  }
  return (
    <div className="lv-atlas">
      <div className="lv-parts" role="group" aria-label={t('atlasParts')}>
        <button type="button" aria-pressed="false" onClick={() => showAtlasPart('map')}>
          <Icon name="atlas" size={18} inherit />
          {t('atlas')}
        </button>
        <button type="button" aria-pressed="true">
          <Icon name="otherWay" size={18} inherit />
          {t('levelEndgame')}
        </button>
      </div>
      <LevelingTab />
    </div>
  )
}
