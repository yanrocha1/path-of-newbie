import type { AtlasPackage } from '../../../../../shared/poe2/atlas'
import { useText } from '../../i18n/use-text'
import { showAtlasPart } from '../../leveling/atlas-part'
import { Button } from '../../system/Button'
import { ListRow, Rows } from '../../system/Rows'
import { AtlasOwnerRow } from '../AtlasOwnerRow'
import { RouteChoice } from '../RouteChoice'
import { TreeRoute } from '../TreeRoute'
import type { MainAtlas } from './use-main-atlas'
import type { MenuEntry } from './use-route-menu'

/** What is not done all the time, in the column while it is open: the route, whose points these are
 *  and all that can be done with them. */
export function AtlasMore(props: {
  atlas: MainAtlas
  file: AtlasPackage
  entries: readonly MenuEntry[]
  onDone: () => void
}): React.JSX.Element {
  const { t } = useText()
  const { atlas, file, entries, onDone } = props
  const all: readonly MenuEntry[] = [
    ...entries,
    { label: t('levelEndgame'), run: () => showAtlasPart('road') }
  ]
  return (
    <div className="mr-part ar-more">
      {atlas.tree.kind === 'main' ? (
        <RouteChoice atlas={file} />
      ) : (
        <TreeRoute tree={atlas.tree} atlas={file} />
      )}
      <Rows label={t('atlasMore')}>
        {all.map(({ label, note, run }) => (
          <ListRow
            key={label}
            title={label}
            text={note}
            onPress={() => {
              onDone()
              run()
            }}
          />
        ))}
      </Rows>
      <AtlasOwnerRow />
      <Button symbol="close" onClick={onDone}>
        {t('close')}
      </Button>
    </div>
  )
}
