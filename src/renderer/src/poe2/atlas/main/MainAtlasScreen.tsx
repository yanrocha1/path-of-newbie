import type { AtlasPackage, AtlasTree } from '../../../../../shared/poe2/atlas'
import { useText } from '../../i18n/use-text'
import { ScreenTitle } from '../../screens/screen-parts'
import { AtlasOwnerRow } from '../AtlasOwnerRow'
import { RouteChoice } from '../RouteChoice'
import type { MainDesign } from './main-design'
import { MapDesign } from './MapDesign'
import { StepsDesign } from './StepsDesign'
import { useMainAtlas } from './use-main-atlas'
import '../../styles/poe2-panels.css'
import '../../styles/poe2-atlas.css'
import '../../styles/poe2-atlas-main.css'
import '../../styles/poe2-atlas-point.css'
// After the others: it undoes some of them.
import '../../styles/poe2-atlas-low.css'

/** The main tree of the Atlas. The trees of the mechanics keep `AtlasMapScreen`. */
export function MainAtlasScreen(props: {
  tree: AtlasTree
  atlas: AtlasPackage
  design: MainDesign
  children?: React.ReactNode
}): React.JSX.Element {
  const { t } = useText()
  const main = useMainAtlas(props.tree)
  return (
    <div className="tree-screen main-atlas">
      <div className="main-first">
        <ScreenTitle name={t('atlas')} />
        {props.children}
        {props.design === 'map' ? <MapDesign atlas={main} /> : <StepsDesign atlas={main} />}
      </div>
      <RouteChoice atlas={props.atlas} />
      <AtlasOwnerRow />
    </div>
  )
}
