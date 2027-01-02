import { useMemo } from 'react'
import type { PlayingTree, PlayingView } from '../../../../shared/poe2/windows/playing'
import { useWordsIn } from '../game-tip/game-texts'
import { act } from '../glance/MiniNotice'
import { readTree, useTreeOf } from '../glance/use-tree-of'
import type { Poe2Texts } from '../i18n/texts'
import type { PlayingTreeData } from '../playing/playing-scene'
import { PlayingTreeMap } from '../playing/PlayingTreeMap'
import { usePointAhead } from '../playing/use-point-ahead'
import { Ember } from '../shell/Ember'
import { useTreeArt } from '../tree/use-tree-art'
import { inGameWords } from '../tree/tree-words'

const nothing = (): void => {}

/** The tree of the app, in the part that is in sight. `near`: still, around the next point alone. */
export function PanelTree(props: {
  view: PlayingView
  tree: PlayingTree
  texts: Poe2Texts
  near?: boolean
}): React.JSX.Element {
  const { view, tree: path, texts, near = false } = props
  const tree = useTreeOf(path.version)
  const drawn = useTreeArt(path.version, readTree)
  // The drawing behind each group is a file of 27 MB once open, too much beside the game.
  const art = useMemo(() => drawn && { ...drawn, patterns: [] }, [drawn])
  const words = useWordsIn(view.gameLanguage, view.gameTexts)
  const data = useMemo(
    (): PlayingTreeData | null | undefined =>
      tree && { shown: inGameWords(tree, words), english: tree, art, words },
    [tree, art, words]
  )
  const shown = useMemo(
    // A press on a point marks it in the app: here that is only for the button that says so.
    () => ({ ...path, clickable: false, ...(near && { ahead: path.ahead.slice(0, 1) }) }),
    [path, near]
  )
  const ahead = usePointAhead({ view, texts, act }, data)
  return (
    <div className="pn-map" data-near={near || undefined} aria-label={texts.t('tree')}>
      {data ? (
        <PlayingTreeMap
          data={data}
          path={shown}
          who={view.who}
          ahead={ahead}
          onClick={nothing}
          onUndo={nothing}
          act={nothing}
          texts={texts}
          tools={null}
          crop={near ? 'still' : 'moving'}
        />
      ) : (
        <div className="pn-wait" role="status">
          {data === null ? <p>{texts.t('playTreeMissing')}</p> : <Ember moving />}
        </div>
      )}
    </div>
  )
}
