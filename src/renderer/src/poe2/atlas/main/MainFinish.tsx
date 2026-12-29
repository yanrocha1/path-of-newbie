import type { AtlasPackage } from '../../../../../shared/poe2/atlas'
import { useText } from '../../i18n/use-text'
import { Button } from '../../system/Button'
import { isRecommended, useRecommended } from '../atlas-recommended'
import { followRecommended } from '../atlas-routes'
import { TreeRoute } from '../TreeRoute'
import { isWholeTree, paidPoints } from './mark-point'
import type { MainAtlas } from './use-main-atlas'

/** In the place of the next point when there is none: the tree or the route is whole, or it has no route. */
export function MainFinish(props: {
  atlas: MainAtlas
  file: AtlasPackage
  onMore: () => void
}): React.JSX.Element {
  const { t } = useText()
  const { atlas, file, onMore } = props
  const { tree, plan, placed, steps } = atlas
  const isMain = tree.kind === 'main'
  const order = useRecommended()
  const recommended = isMain && order
  const isWhole = isWholeTree(atlas)
  if (!plan && !isWhole) {
    return isMain ? (
      <section className="mr-part point-card" tabIndex={-1}>
        <p>{placed.length > 0 && recommended ? t('atlasGoesOnFrom') : t('atlasNoPlan')}</p>
        {recommended ? (
          <Button kind="main" onClick={() => followRecommended(tree.id)}>
            {t('atlasUseRecommended')}
          </Button>
        ) : null}
      </section>
    ) : (
      <TreeRoute tree={tree} atlas={file} />
    )
  }
  const route = paidPoints(
    tree,
    steps.map(({ point }) => point)
  )
  const count = isWhole ? paidPoints(tree).length : route.length
  const goesOn = !isWhole && recommended && plan !== null && !isRecommended(plan)
  const note = isWhole
    ? !isMain
      ? 'atlasTreeDoneNote'
      : count === 1
        ? 'atlasMainDoneNoteOne'
        : 'atlasMainDoneNote'
    : count === 1
      ? 'atlasMainRouteDoneNoteOne'
      : 'atlasMainRouteDoneNote'
  return (
    <section className="mr-part point-card" tabIndex={-1}>
      {count > 0 ? <p>{t(note, { n: count })}</p> : null}
      {goesOn ? (
        <Button kind="main" onClick={() => followRecommended(tree.id)}>
          {t('atlasUseRecommended')}
        </Button>
      ) : isMain ? (
        <Button kind="main" onClick={onMore}>
          {t('atlasToMechanics')}
        </Button>
      ) : plan ? (
        <TreeRoute tree={tree} atlas={file} />
      ) : null}
    </section>
  )
}
