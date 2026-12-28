import {
  withoutPoint,
  type AtlasNode,
  type AtlasShownPart,
  type AtlasTree
} from '../../../../shared/poe2/atlas'
import { useText } from '../i18n/use-text'
import { RuledTitle } from '../screens/Panel'
import { Icon } from '../shell/Icon'
import { AtlasGate } from './AtlasNextStep'
import { askedOnWay, changeAtlas, hasPointsFor, placePath, useTreeProgress } from './atlas-progress'
import { useHeldByOther, wayBeside } from './game-in-atlas'
import { useAtlasWords } from './use-atlas-words'

type Point = { tree: AtlasTree; node: AtlasNode; parts: readonly AtlasShownPart[] }

function PointActions({ tree, node, parts }: Point): React.JSX.Element | null {
  const { t } = useText()
  const { pointTitle } = useAtlasWords()
  const { placed, passed } = useTreeProgress(tree.id)
  const held = useHeldByOther(tree.id)
  if (tree.starts.includes(node.id)) {
    return null
  }
  if (placed.includes(node.id)) {
    return (
      <>
        <p className="muted">{t('atlasIsPlaced')}</p>
        <button
          type="button"
          className="secondary"
          onClick={() => changeAtlas(tree.id, { placed: withoutPoint(tree, placed, node.id) })}
        >
          {t('atlasTakeOut')}
        </button>
      </>
    )
  }
  const path = wayBeside(tree, placed, held, node.id)
  if (!path || !hasPointsFor(tree, [...placed, ...path])) {
    return <p className="muted">{t(path ? 'atlasNoPoints' : 'atlasNoPath')}</p>
  }
  const steps = parts.flatMap((part) => part.steps)
  const asked = askedOnWay(path, steps, passed)
  if (asked) {
    const about = tree.nodes[String(asked.point)]
    return (
      <AtlasGate
        key={asked.point}
        question={asked.gate ?? ''}
        about={about && about.id !== node.id ? pointTitle(about) : undefined}
        onYes={() => changeAtlas(tree.id, { passed: [...passed, asked.point] })}
      />
    )
  }
  return (
    <>
      {path.length > 1 ? <p className="muted">{t('atlasPathNote')}</p> : null}
      <button
        type="button"
        className="secondary"
        // The option the route asks for is not on this side of the screen, so none is marked.
        onClick={() => placePath(tree, path, [])}
      >
        <Icon name="accept" />
        {path.length === 1 ? t('atlasMark') : t('atlasMarkPath', { n: path.length })}
      </button>
    </>
  )
}

/** The options of a point; in a placed one the person says which they chose. */
function PointOptions(props: { tree: AtlasTree; node: AtlasNode }): React.JSX.Element | null {
  const { t } = useText()
  const { tree, node } = props
  const { placed, options } = useTreeProgress(tree.id)
  if (node.options.length === 0) {
    return null
  }
  const isPlaced = placed.includes(node.id)
  return (
    <div role="group" aria-label={t('atlasOptions')} className="atlas-options">
      <p className="muted">{t(isPlaced ? 'atlasOptionsPlaced' : 'atlasOptions')}</p>
      {node.options.map(({ id, name, stats }, index) => (
        <button
          key={id}
          type="button"
          disabled={!isPlaced}
          aria-pressed={isPlaced && options[String(node.id)] === id}
          onClick={() => changeAtlas(tree.id, { options: { ...options, [node.id]: id } })}
        >
          <span lang={name ? tree.language : undefined}>
            {name || t('atlasOption', { n: index + 1 })}
            <small>{name ? stats.join(' · ') : t('atlasHidden')}</small>
          </span>
        </button>
      ))}
    </div>
  )
}

export function AtlasChosenPoint(props: {
  tree: AtlasTree
  node: AtlasNode | undefined
  parts: readonly AtlasShownPart[]
  numbers: ReadonlyMap<number, number>
  /** While a plan is being made a click changes the plan, not what is placed. */
  making: boolean
}): React.JSX.Element | null {
  const { t } = useText()
  const { pointTitle, effectLines } = useAtlasWords()
  const { tree, node, parts, numbers } = props
  if (!node) {
    return null
  }
  const number = numbers.get(node.id)
  return (
    <>
      <RuledTitle>{t('chosenPoint')}</RuledTitle>
      <div aria-live="polite">
        <div lang={node.name ? tree.language : undefined}>
          <h2>{pointTitle(node, number)}</h2>
          {effectLines(node).map((line, index) => (
            <p key={index}>{line}</p>
          ))}
        </div>
        {node.level === undefined ? null : <p>{t('atlasLevel', { n: node.level })}</p>}
        {node.requires === undefined ? null : (
          <p>
            <b>{t('atlasRequires')}</b> {node.requires || t('atlasRequiresHidden')}
          </p>
        )}
        {number === undefined ? null : <p className="muted">{t('atlasInPlan', { n: number })}</p>}
        {node.point === 'choice' ? <p>{t('atlasChangesFree')}</p> : null}
        {props.making ? null : (
          <>
            <PointOptions tree={tree} node={node} />
            <PointActions tree={tree} node={node} parts={parts} />
          </>
        )}
      </div>
    </>
  )
}
