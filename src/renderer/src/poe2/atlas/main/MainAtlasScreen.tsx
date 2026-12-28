import type { AtlasPackage, AtlasTree } from '../../../../../shared/poe2/atlas'
import { useText } from '../../i18n/use-text'
import { ScreenTitle } from '../../screens/screen-parts'
import { AtlasOwnerRow } from '../AtlasOwnerRow'
import { RouteChoice } from '../RouteChoice'
import { MainScreen } from './MainScreen'
import { useMainDesign } from './map-design/main-design'
import { MapDesign } from './map-design/MapDesign'
import '../../styles/poe2-panels.css'
import '../../styles/poe2-atlas.css'
import '../../styles/poe2-atlas-main.css'
import '../../styles/poe2-atlas-point.css'
// After the others: it undoes some of them.
import '../../styles/poe2-atlas-low.css'
import '../../styles/poe2-atlas-map-design.css'

/** The main tree of the Atlas. The trees of the mechanics keep `AtlasMapScreen`. */
export function MainAtlasScreen(props: {
  tree: AtlasTree
  atlas: AtlasPackage
  children?: React.ReactNode
}): React.JSX.Element {
  const { t } = useText()
  const design = useMainDesign((state) => state.design)
  return (
    <div className="tree-screen main-atlas">
      <div className="main-first">
        <ScreenTitle name={t('atlas')} />
        {props.children}
        {design === 'map' ? (
          <MapDesign tree={props.tree} />
        ) : (
          <MainScreen tree={props.tree} file={props.atlas} />
        )}
      </div>
      <RouteChoice atlas={props.atlas} />
      <AtlasOwnerRow />
    </div>
  )
}
