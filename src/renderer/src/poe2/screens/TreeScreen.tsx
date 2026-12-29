import { EXAMPLE_CHARACTER } from '../data/example-build'
import { EXAMPLE_TREE } from '../data/example-paths'
import { useText } from '../i18n/use-text'
import { MapRoom } from '../map-room/MapRoom'
import { useDialog } from '../shell/dialog'
import { Button } from '../system/Button'
import { Choice } from '../system/Choice'
import { Progress } from '../system/Numbers'
import { ScreenTitle } from '../system/ScreenTitle'
import { useExampleSession } from './example-session'
import { MapLegend, PlanList, useMapNumbers } from './map-parts'
import { PassiveMapView, type NodeState } from './PassiveMapView'

const setView = (treeView: 'now' | 'goal'): void => useExampleSession.setState({ treeView })

export function TreeScreen(): React.JSX.Element {
  const { t, l } = useText()
  const { open } = useDialog()
  const view = useExampleSession((state) => state.treeView)
  const numberOf = useMapNumbers('tree')
  const { map, planned, replaced, plan, shieldBonus, free, jewels } = EXAMPLE_TREE
  const [used, total] = EXAMPLE_CHARACTER.treePoints
  const goal = view === 'goal'
  const views = [
    { value: 'now', name: t('treeNow') },
    { value: 'goal', name: t('treeGoal') }
  ] as const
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

  const showJewels = (): void =>
    open({
      title: t('jewelsTitle'),
      body: jewels.map((jewel) => <p key={jewel.en}>{l(jewel)}</p>)
    })
  return (
    <MapRoom
      words={
        <>
          <ScreenTitle
            above={t('pointsOf', { n: goal ? total : used, total })}
            title={t('tree')}
            overPicture
          />
          <Choice label={t('tree')} options={views} value={view} onChange={setView} />
        </>
      }
      map={
        <PassiveMapView
          map={map}
          stateOf={stateOf}
          numberOf={numberOf}
          nameOf={(id) => map.nodes[id]?.[3] ?? ''}
        />
      }
      side={
        <>
          <PlanList
            title={t('nextPoints')}
            points={plan.map((point, index) => ({
              key: String(index),
              number: point.node ? numberOf(point.node) : null,
              title: l(point.title),
              detail: point.detail && l(point.detail)
            }))}
          />
          <p>
            {l({ pt: `+${shield}% de escudo`, en: `+${shield}% shield` })}
            <br />
            {l(EXAMPLE_TREE.chaosDamage)}
          </p>
          <div className="mr-line">
            <Button onClick={showJewels}>{t('jewels', { n: jewels.length })}</Button>
          </div>
        </>
      }
      sideFoot={
        <Progress
          done={t('atlasCount', { n: goal ? total : used, total })}
          missing={t('pointsFree', { n: goal ? 0 : free })}
          value={goal ? total : used}
          of={total}
        />
      }
      foot={<MapLegend />}
    />
  )
}
