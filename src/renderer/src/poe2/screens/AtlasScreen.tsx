import { EXAMPLE_ATLAS } from '../data/example-paths'
import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useDialog } from '../shell/dialog'
import { Icon } from '../shell/Icon'
import { useExampleSession } from './example-session'
import { MapLegend, PlanList, useMapNumbers } from './map-parts'
import { PassiveMapView, type NodeState } from './PassiveMapView'
import { ScreenTitle } from './screen-parts'

const { map, start, steps, total } = EXAMPLE_ATLAS
const orderOf = (id: string): number => steps.findIndex((step) => step.node === id)

export function AtlasScreen(): React.JSX.Element {
  const { t, l } = useText()
  const { open } = useDialog()
  const done = useExampleSession((state) => state.atlasStep)
  const spoilers = usePoe2Preferences((state) => state.spoilers)
  const numberOf = useMapNumbers('atlas')
  const goTo = (step: number): void => useExampleSession.setState({ atlasStep: step })
  const finished = done >= steps.length
  const latest = steps[done - 1]

  const stateOf = (id: string): NodeState => {
    const order = orderOf(id)
    if (id === start || (order >= 0 && order < done)) {
      return 'on'
    }
    return numberOf(id) !== null ? 'next' : order < 0 ? '' : 'planned'
  }
  const nameOf = (id: string): string => {
    const order = orderOf(id)
    return order < 0 ? t('atlas') : t('atlasPoint', { n: order + 1 })
  }
  // A bonus can hint at game content, so it needs the person's permission.
  const effectOf = (step: (typeof steps)[number]): string =>
    spoilers ? l(step.effect) : t('atlasHidden')
  const showBonuses = (): void =>
    open({
      title: t('atlasBonusTitle'),
      body: !done ? (
        <p>{t('atlasNone')}</p>
      ) : spoilers ? (
        steps.slice(0, done).map((step) => <p key={step.node}>{l(step.effect)}</p>)
      ) : (
        <p>{t('atlasHidden')}</p>
      )
    })

  return (
    <div className="screen">
      <ScreenTitle name={t('atlas')}>
        <button type="button" className="action" onClick={showBonuses}>
          <Icon name="atlas" />
          {t('atlasBonus')}
        </button>
      </ScreenTitle>
      <div className="facts">
        <b>{t('pointsOf', { n: done, total })}</b>
        <span>{t('atlasRoute', { n: done, total: steps.length })}</span>
        {latest && spoilers ? <span>{l(latest.effect)}</span> : null}
      </div>
      <div className="map-and-plan">
        <div>
          <PassiveMapView map={map} stateOf={stateOf} numberOf={numberOf} nameOf={nameOf} />
          <MapLegend />
        </div>
        <section>
          <h3>{t(finished ? 'atlasDone' : 'nextPoints')}</h3>
          <PlanList
            points={steps.slice(done, done + 3).map((step) => ({
              key: step.node,
              number: numberOf(step.node),
              title: nameOf(step.node),
              detail: effectOf(step)
            }))}
          />
          <div className="buttons">
            {finished ? null : (
              <button type="button" className="primary" onClick={() => goTo(done + 1)}>
                <Icon name="accept" inherit />
                {t('atlasMark')}
              </button>
            )}
            {done > 0 ? (
              <button type="button" className="secondary" onClick={() => goTo(done - 1)}>
                {t('atlasUnmark')}
              </button>
            ) : null}
          </div>
        </section>
      </div>
    </div>
  )
}
