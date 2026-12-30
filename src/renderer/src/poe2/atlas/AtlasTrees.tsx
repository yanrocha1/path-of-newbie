import { isAtlasPoint, planSteps, pointsUsed, type AtlasTree } from '../../../../shared/poe2/atlas'
import { MASTERS, masters, orderOf } from '../../../../shared/poe2/atlas-masters/atlas-masters'
import { GameArtImage, useGameArt } from '../art/game-art/GameArtImage'
import { hasGameArt } from '../art/game-art/game-art'
import { useText } from '../i18n/use-text'
import { Icon } from '../shell/Icon'
import { showTree } from './atlas-place'
import { useTreeProgress } from './atlas-progress'
import { pointsLeft } from './route-points'
import { pointsSaid, treeName } from './route-words'

/** The emblem of a tree, or the symbol of the Atlas for one without it. */
export function Emblem({ tree }: { tree: AtlasTree }): React.JSX.Element {
  useGameArt()
  const art = { kind: 'emblem', name: tree.icon ?? '' } as const
  return (
    <span className="ar-emblem">
      {hasGameArt(art) ? <GameArtImage layers={[{ art }]} size={44} /> : <Icon name="atlas" />}
    </span>
  )
}

function TreeChoice(props: { tree: AtlasTree; name: string; isShown: boolean }): React.JSX.Element {
  const { t } = useText()
  const { tree, name, isShown } = props
  const { placed, plan } = useTreeProgress(tree.id)
  const used = pointsUsed(
    tree,
    placed.filter((id) => isAtlasPoint(tree, id))
  )
  const left = pointsLeft(
    tree,
    planSteps(plan).map(({ point }) => point),
    placed
  )
  return (
    <button type="button" aria-pressed={isShown} onClick={() => showTree(tree.id)}>
      <Emblem tree={tree} />
      <span>
        <b>{name}</b>
        <small>
          {tree.kind === 'main' && left > 0
            ? t(left === 1 ? 'atlasLeftOne' : 'atlasLeft', { n: left })
            : used > 0
              ? pointsSaid(t, tree, used)
              : t('atlasBegin')}
        </small>
      </span>
    </button>
  )
}

function MastersChoice({ isShown }: { isShown: boolean }): React.JSX.Element {
  const { t } = useText()
  const marks = useTreeProgress(MASTERS)
  const four = masters.flatMap((one) => orderOf(one, marks))
  const n = four.filter(({ id }) => marks.placed.includes(id)).length
  return (
    <button type="button" aria-pressed={isShown} onClick={() => showTree(MASTERS)}>
      <span className="ar-emblem">
        <Icon name="followers" />
      </span>
      <span>
        <b>{t('mastersName')}</b>
        <small>{n > 0 ? t('atlasCount', { n, total: four.length }) : t('atlasBegin')}</small>
      </span>
    </button>
  )
}

/** Every tree of the Atlas and its masters, in the strip under the map. */
export function AtlasTrees(props: {
  trees: readonly AtlasTree[]
  shown: string
}): React.JSX.Element {
  const { t } = useText()
  const { trees, shown } = props
  return (
    <div className="ar-trees" role="group" aria-label={t('atlasTrees')}>
      {trees.map((one) => (
        <TreeChoice
          key={one.id}
          tree={one}
          name={treeName(t, trees, one)}
          isShown={one.id === shown}
        />
      ))}
      <MastersChoice isShown={shown === MASTERS} />
    </div>
  )
}
