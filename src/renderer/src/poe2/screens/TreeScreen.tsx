import { EXAMPLE_CHARACTER } from '../data/example-build'
import { EXAMPLE_TREE } from '../data/example-paths'
import { useText, type TextKey } from '../i18n/use-text'
import { useDialog } from '../shell/dialog'
import { useExampleSession } from './example-session'
import { MapLegend, PlanList, useMapNumbers } from './map-parts'
import { PassiveMapView, type NodeState } from './PassiveMapView'
import { ScreenTitle } from './screen-parts'

const VIEWS = [
  ['now', 'treeNow'],
  ['goal', 'treeGoal']
] as const satisfies readonly (readonly [string, TextKey])[]

export function TreeScreen(): React.JSX.Element {
  const { t, l } = useText()
  const { open } = useDialog()
  const view = useExampleSession((state) => state.treeView)
  const numberOf = useMapNumbers('tree')
  const { map, planned, replaced, plan, shieldBonus, free, jewels } = EXAMPLE_TREE
  const [used, total] = EXAMPLE_CHARACTER.treePoints
  const goal = view === 'goal'
  const shield = goal ? shieldBonus.goal : shieldBonus.current

  const stateOf = (id: string): NodeState => {
    if (numberOf(id) !== null) {
      return 'next'
    }
    if (planned.includes(id)) {
      return goal ? 'on' : 'planned'
    }
    if (replaced.includes(id)) {
      return goal ? '' : 'on'
    }
    return map.nodes[id]?.[4] ? 'on' : ''
  }

  return (
    <div className="screen">
      <ScreenTitle name={t('tree')}>
        <div className="choices">
          {VIEWS.map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={view === value}
              onClick={() => useExampleSession.setState({ treeView: value })}
            >
              {t(label)}
            </button>
          ))}
        </div>
      </ScreenTitle>
      <div className="facts">
        <b>{t('pointsOf', { n: goal ? total : used, total })}</b>
        <span>{t('pointsFree', { n: goal ? 0 : free })}</span>
        <span>{l({ pt: `+${shield}% de escudo`, en: `+${shield}% shield` })}</span>
        <span>{l(EXAMPLE_TREE.chaosDamage)}</span>
        <button
          type="button"
          onClick={() =>
            open({
              title: t('jewelsTitle'),
              body: jewels.map((jewel) => <p key={jewel.en}>{l(jewel)}</p>)
            })
          }
        >
          {t('jewels', { n: jewels.length })}
        </button>
      </div>
      <div className="map-and-plan">
        <div>
          <PassiveMapView
            map={map}
            stateOf={stateOf}
            numberOf={numberOf}
            nameOf={(id) => map.nodes[id]?.[3] ?? ''}
          />
          <MapLegend />
        </div>
        <section>
          <h3>{t('nextPoints')}</h3>
          <PlanList
            points={plan.map((point, index) => ({
              key: String(index),
              number: point.node ? numberOf(point.node) : null,
              title: l(point.title),
              detail: point.detail && l(point.detail)
            }))}
          />
        </section>
      </div>
    </div>
  )
}
