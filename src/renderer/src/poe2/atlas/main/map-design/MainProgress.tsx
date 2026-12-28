import { useText } from '../../../i18n/use-text'
import { Icon } from '../../../shell/Icon'
import { undoAtlas } from '../../atlas-progress'
import type { MainAtlas } from '../use-main-atlas'

export function MainProgress({ atlas }: { atlas: MainAtlas }): React.JSX.Element {
  const { t } = useText()
  const { done, total, canUndo, tree } = atlas
  return (
    <div className="main-progress">
      {total > 0 ? <span>{t('atlasPlacedOf', { n: done, total })}</span> : null}
      {canUndo ? (
        <button type="button" className="quiet" onClick={() => undoAtlas(tree.id)}>
          <Icon name="undo" size={16} />
          {t('undo')}
        </button>
      ) : null}
    </div>
  )
}
