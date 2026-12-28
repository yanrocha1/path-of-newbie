import { useText } from '../../i18n/use-text'
import { useRecommended } from '../atlas-recommended'
import { followRecommended } from '../atlas-routes'
import type { MainAtlas } from './use-main-atlas'

/** In the place of the next point when there is none: the tree is whole, or it has no route. */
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
  return (
    <section className="point-card is-next">
      <h2>{t('atlasMainDone')}</h2>
      <p>{t('atlasMainDoneNote', { n: atlas.total })}</p>
      <div className="buttons">
        <button
          type="button"
          className="primary"
          onClick={() =>
            document.querySelector('.atlas-choice')?.scrollIntoView({ block: 'center' })
          }
        >
          {t('atlasToMechanics')}
        </button>
      </div>
    </section>
  )
}
