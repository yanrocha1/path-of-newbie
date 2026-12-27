import { useState } from 'react'
import { Ember } from '../shell/Ember'
import { MAP_AREA } from '../tree/use-map-wheel'
import type { PlayingPart } from './playing-part'
import { PlayingLevel } from './PlayingLevel'
import type { PlayingTreeData } from './playing-scene'
import { PlayingTreeMap } from './PlayingTreeMap'
import type { PointAhead } from './use-point-ahead'

/** The tree around the next point, with the rarely used buttons in its corner. */
export function PlayingPath(
  props: PlayingPart & {
    data: PlayingTreeData | null | undefined
    ahead: PointAhead
    /** There is no point to spend: the next one waits, unlit. */
    isResting?: boolean
    tools: React.ReactNode
    /** What the person opened to read: over the tree, in the place of the notice of a level. */
    opened?: React.ReactNode
    /** Something else has the turn to be told. */
    isLevelQuiet?: boolean
  }
): React.JSX.Element {
  const { view, texts, act, data, ahead } = props
  const { t } = texts
  const path = view.tree
  const [notice, setNotice] = useState<HTMLElement | null>(null)
  return (
    <section className="pl-path" aria-label={t('tree')} {...MAP_AREA}>
      {path && data ? (
        <PlayingTreeMap
          data={data}
          path={path}
          who={view.who}
          ahead={ahead}
          isResting={props.isResting}
          onClick={(id, click) =>
            act({ name: click === 'take' ? 'playing-take' : 'playing-drop', id })
          }
          clicked={view.clicked}
          onUndo={() => act({ name: 'playing-undo' })}
          jewels={view.jewels}
          act={act}
          texts={texts}
          tools={props.tools}
          notice={notice}
        />
      ) : (
        <>
          <div className="pl-map pl-empty" role="status">
            {view.example ? (
              <p>{t('playNoTree')}</p>
            ) : data === null ? (
              <p>{t('playTreeMissing')}</p>
            ) : (
              <Ember moving />
            )}
          </div>
          <div className="pl-tools">{props.tools}</div>
        </>
      )}
      {props.opened ? (
        <div ref={setNotice} className="pl-opened">
          {props.opened}
        </div>
      ) : props.isLevelQuiet ? null : (
        <PlayingLevel view={view} texts={texts} act={act} place={setNotice} />
      )}
    </section>
  )
}
