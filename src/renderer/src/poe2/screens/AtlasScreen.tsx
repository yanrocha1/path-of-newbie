import { EXAMPLE_ATLAS } from '../data/example-paths'
import { useText } from '../i18n/use-text'
import { AtlasPainting } from '../atlas/AtlasPainting'
import { MapRoom } from '../map-room/MapRoom'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useDialog } from '../shell/dialog'
import { Button } from '../system/Button'
import { Progress } from '../system/Numbers'
import { ScreenTitle } from '../system/ScreenTitle'
import { useExampleSession } from './example-session'
import { MapLegend, PlanList, useMapNumbers } from './map-parts'
import { PassiveMapView, type NodeState } from './PassiveMapView'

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
    <MapRoom
      picture={<AtlasPainting />}
      words={
        <>
          <ScreenTitle above={t('pointsOf', { n: done, total })} title={t('atlas')} overPicture />
          <Button symbol="atlas" onClick={showBonuses}>
            {t('atlasBonus')}
          </Button>
        </>
      }
      map={<PassiveMapView map={map} stateOf={stateOf} numberOf={numberOf} nameOf={nameOf} />}
      side={
        <>
          <PlanList
            title={t(finished ? 'atlasDone' : 'nextPoints')}
            points={steps.slice(done, done + 3).map((step) => ({
              key: step.node,
              number: numberOf(step.node),
              title: nameOf(step.node),
              detail: effectOf(step)
            }))}
          />
          <div className="mr-line">
            {finished ? null : (
              <Button kind="main" symbol="accept" onClick={() => goTo(done + 1)}>
                {t('atlasMark')}
              </Button>
            )}
            {done > 0 ? <Button onClick={() => goTo(done - 1)}>{t('atlasUnmark')}</Button> : null}
          </div>
          {latest && spoilers ? <p>{l(latest.effect)}</p> : null}
        </>
      }
      sideFoot={
        <Progress
          done={t('atlasRoute', { n: done, total: steps.length })}
          value={done}
          of={steps.length}
        />
      }
      foot={<MapLegend />}
    />
  )
}
