import { reachOfSource } from '../../../../shared/poe2/build/build-parts'
import { useText } from '../i18n/use-text'
import { useShownBuild } from '../live/played'
import { Icon } from '../shell/Icon'
import { editParts, moreParts } from './bring-parts'
import { useKeptBuilds } from '../build/kept-builds'
import '../styles/poe2-parts.css'

/** On the build's own screen: how many phases of the guide it has, how far it goes, and changing it. */
export function PhasesLine(): React.JSX.Element | null {
  const { t } = useText()
  const build = useShownBuild()
  const isListed = useKeptBuilds(({ kept }) => kept.some(({ current }) => current))
  if (!build || !isListed || build.source.kind !== 'planner') {
    return null
  }
  const n = (build.source.parts ?? []).filter(({ used }) => used).length
  const reach = reachOfSource(build.source)
  if (n < 2 && !reach) {
    return null
  }
  return (
    <p className="phases-line">
      <span>
        {[
          n > 1 ? t('partsOfGuide', { n }) : null,
          reach ? t(reach.isSure ? 'partsReach' : 'partsReachAbout', { n: reach.level }) : null
        ]
          .filter(Boolean)
          .join(' \u00b7 ')}
      </span>
      {reach ? (
        <button type="button" className="action" onClick={moreParts}>
          <Icon name="download" size={16} />
          {t('partsRest')}
        </button>
      ) : null}
      <button type="button" className="action" onClick={() => void editParts()}>
        {t('partsChange')}
      </button>
    </p>
  )
}
