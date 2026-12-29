import { useText } from '../i18n/use-text'
import { SetMark } from '../system/SetMark'
import type { TreeMapProps } from './TreeMap'
import type { TreeScene } from './tree-scene'

/** What each look of a point means, in the strip under the tree. */
export function TreeKey(props: {
  scene: TreeScene
  states: TreeMapProps['states']
}): React.JSX.Element {
  const { t } = useText()
  const { scene, states } = props
  const drawn = [...scene.marked, ...scene.planned]
  return (
    <ul className="mr-key">
      {(['on', 'later', 'next'] as const).map((state) =>
        states[state] ? (
          <li key={state}>
            <i data-is={state} />
            {states[state]}
          </li>
        ) : null
      )}
      {drawn.some(({ leaving }) => leaving) ? (
        <li>
          <i data-is="leaving" />
          {t('treeGiveBack')}
        </li>
      ) : null}
      {drawn.some(({ set }) => set !== undefined)
        ? ([1, 2] as const).map((set) => (
            <li key={set}>
              <SetMark set={set} />
              {t('treeKeySet', { n: set })}
            </li>
          ))
        : null}
    </ul>
  )
}
