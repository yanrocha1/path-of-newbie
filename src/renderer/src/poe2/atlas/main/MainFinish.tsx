import { pointsUsed } from '../../../../../shared/poe2/atlas'
import { useText } from '../../i18n/use-text'
import { isRecommended, useRecommended } from '../atlas-recommended'
import { followRecommended } from '../atlas-routes'
import type { MainAtlas } from './use-main-atlas'

/** In the place of the next point when there is none: the tree or the route is whole, or it has no route. */
export function MainFinish({ atlas }: { atlas: MainAtlas }): React.JSX.Element {
  const { t } = useText()
  const recommended = useRecommended()
  if (!atlas.plan) {
    return (
      <section className="point-card">
        <p>{atlas.placed.length > 0 && recommended ? t('atlasGoesOnFrom') : t('atlasNoPlan')}</p>
        {recommended ? (
          <div className="buttons">
            <button
              type="button"
              className="primary"
              onClick={() => followRecommended(atlas.tree.id)}
            >
              {t('atlasUseRecommended')}
            </button>
          </div>
        ) : null}
      </section>
    )
  }
  const isPaid = (id: number): boolean => pointsUsed(atlas.tree, [id]) > 0
  const paid = Object.keys(atlas.tree.nodes).map(Number).filter(isPaid)
  const isWhole = paid.every((id) => atlas.placed.includes(id))
  const route = atlas.steps
    .map(({ point }) => point)
    .filter((id) => isPaid(id) && !atlas.held.includes(id))
  const count = isWhole ? paid.length : route.length
  const goesOn = !isWhole && recommended && !isRecommended(atlas.plan)
  const note = isWhole
    ? count === 1
      ? 'atlasMainDoneNoteOne'
      : 'atlasMainDoneNote'
    : count === 1
      ? 'atlasMainRouteDoneNoteOne'
      : 'atlasMainRouteDoneNote'
  return (
    <section className="point-card is-next">
      <h2 tabIndex={-1}>{t(isWhole ? 'atlasMainDone' : 'atlasMainRouteDone')}</h2>
      {count > 0 ? <p>{t(note, { n: count })}</p> : null}
      <div className="buttons">
        {goesOn ? (
          <button
            type="button"
            className="primary"
            onClick={() => followRecommended(atlas.tree.id)}
          >
            {t('atlasUseRecommended')}
          </button>
        ) : (
          <button
            type="button"
            className="primary"
            onClick={() =>
              document.querySelector('.atlas-choice')?.scrollIntoView({ block: 'center' })
            }
          >
            {t('atlasToMechanics')}
          </button>
        )}
      </div>
    </section>
  )
}
