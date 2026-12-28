import { useState } from 'react'
import type {
  AtlasNode,
  AtlasShownPart,
  AtlasShownStep,
  AtlasTree
} from '../../../../shared/poe2/atlas'
import { postponed } from '../../../../shared/poe2/atlas-tools/route-maker'
import { useText } from '../i18n/use-text'
import { Icon } from '../shell/Icon'
import {
  askedOnWay,
  changeAtlas,
  hasPointsFor,
  placePath,
  type AtlasProgress
} from './atlas-progress'
import { useHeldByOther, wayBeside } from './game-in-atlas'
import { useAtlasWords } from './use-atlas-words'
import { useWhyWords } from './use-why-words'

/** What the open part is about, before its next step. */
export function AtlasPartHead(props: {
  part: AtlasShownPart
  index: number
  count: number
}): React.JSX.Element {
  const { t } = useText()
  const whyWords = useWhyWords()
  const { part, index, count } = props
  const { title, goal, warning, why, opinion } = part
  const place = t('atlasPartOf', { n: index + 1, total: count })
  return (
    <div className="atlas-part">
      {title || count > 1 ? <h2>{title || place}</h2> : null}
      {title && count > 1 ? <p className="muted">{place}</p> : null}
      {opinion ? <p className="atlas-opinion">{t('atlasOpinion')}</p> : null}
      {goal ? <p>{t('atlasGoal', { goal })}</p> : null}
      {why.length > 0 ? <p>{t('atlasWhy', { why: whyWords(why) })}</p> : null}
      {warning === null ? null : (
        <p className="atlas-warning">
          <b>{t('atlasWarning')}</b> {warning || t('atlasWarningHidden')}
        </p>
      )}
    </div>
  )
}

/** The question a step can put before it. "Not yet" keeps asking; nothing is lost. */
export function AtlasGate(props: {
  question: string
  /** The point it is about, when that is not the one on the screen. */
  about?: string
  onYes: () => void
}): React.JSX.Element {
  const { t } = useText()
  const [waiting, setWaiting] = useState(false)
  return (
    <section className="atlas-gate" aria-label={t('atlasGate')}>
      <p className="muted">
        {props.about ? t('atlasGateOnWay', { point: props.about }) : t('atlasGate')}
      </p>
      <h2>{props.question || t('atlasGateHidden')}</h2>
      <div className="buttons">
        <button type="button" className="primary" onClick={props.onYes}>
          {t('atlasGateYes')}
        </button>
        <button type="button" className="secondary" onClick={() => setWaiting(true)}>
          {t('atlasGateNo')}
        </button>
      </div>
      <p role="status">{waiting ? t('atlasGateWait') : null}</p>
    </section>
  )
}

/** The plan with this point after the next ones, for one the game does not give the person yet: the
 *  data does not say what a point asks for. Null when nothing can go ahead of it. */
export function withLater(
  tree: AtlasTree,
  { plan, placed }: Pick<AtlasProgress, 'plan' | 'placed'>,
  point: number
) {
  const at = plan?.parts.findIndex(({ steps }) => steps.some((step) => step.point === point)) ?? -1
  const part = plan?.parts[at]
  if (!plan || !part) {
    return null
  }
  const steps = postponed(tree, part.steps, placed, point)
  return steps === part.steps ? null : { ...plan, parts: plan.parts.with(at, { ...part, steps }) }
}

/** The plan's next point: what it is, what to choose in it, why, and the question before it. */
export function AtlasNextStep(props: {
  tree: AtlasTree
  progress: AtlasProgress
  part: AtlasShownPart
  /** The whole plan's: the way here can go through steps of another part. */
  steps: readonly AtlasShownStep[]
  node: AtlasNode
  /** Which point of the route it is; none for one the game gives. */
  number: number | undefined
  onOpen: () => void
}): React.JSX.Element {
  const { t } = useText()
  const { pointTitle, effectLines } = useAtlasWords()
  const { tree, progress, part, node, number } = props
  const { placed, passed, options } = progress
  const step = part.steps.find(({ point }) => point === node.id)
  const optionIndex = node.options.findIndex(({ id }) => id === step?.option)
  const option = node.options[optionIndex]
  const path = wayBeside(tree, placed, useHeldByOther(tree.id), node.id)
  const asked = askedOnWay(path?.length ? path : [node.id], props.steps, passed)
  const askedNode = asked && asked.point !== node.id ? tree.nodes[String(asked.point)] : undefined
  const lang = tree.language
  const later = withLater(tree, progress, node.id)
  const chooseOption = (): void => {
    if (option) {
      changeAtlas(tree.id, { options: { ...options, [node.id]: option.id } })
    }
  }
  return (
    <div className="atlas-step">
      <button type="button" className="atlas-step-name" onClick={props.onOpen}>
        {number === undefined ? null : <b>{number}</b>}
        <span lang={node.name ? lang : undefined}>{pointTitle(node, number)}</span>
      </button>
      <ul className="atlas-effects" lang={lang}>
        {effectLines(node).map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {step?.option && option ? (
        <p>
          <b>{t('atlasChooseOption')}</b>{' '}
          {option.name ? (
            <span lang={lang}>{option.name}</span>
          ) : (
            t('atlasOptionHidden', { n: optionIndex + 1 })
          )}
        </p>
      ) : step?.option ? (
        <p className="muted">{t('atlasOptionGone')}</p>
      ) : null}
      {step?.reason == null && !step?.onTheWay ? null : (
        <p>
          <b>{t('atlasReason')}</b>{' '}
          {step.onTheWay ? t('atlasOnTheWay') : step.reason || t('atlasReasonHidden')}
        </p>
      )}
      {node.point === 'choice' ? <p>{t('atlasChangesFree')}</p> : null}
      {node.point === 'free' ? <p>{t('atlasFreePoint')}</p> : null}
      {node.requires === undefined ? null : (
        <p>
          <b>{t('atlasRequires')}</b> {node.requires || t('atlasRequiresHidden')}
        </p>
      )}
      {asked ? (
        <AtlasGate
          // Another question starts without the answer of the one before.
          key={asked.point}
          question={asked.gate ?? ''}
          about={askedNode && pointTitle(askedNode)}
          onYes={() => changeAtlas(tree.id, { passed: [...passed, asked.point] })}
        />
      ) : path?.length === 0 ? (
        // The point is placed; only its option was never said.
        <div className="buttons">
          <button type="button" className="primary" onClick={chooseOption}>
            <Icon name="accept" inherit />
            {t('atlasOptionChosen')}
          </button>
        </div>
      ) : path && hasPointsFor(tree, [...placed, ...path]) ? (
        <div className="buttons">
          <button
            type="button"
            className="primary"
            onClick={() => placePath(tree, path, part.steps)}
          >
            <Icon name="accept" inherit />
            {path.length === 1 ? t('atlasMark') : t('atlasMarkPath', { n: path.length })}
          </button>
          {later ? (
            <button
              type="button"
              className="quiet"
              onClick={() => changeAtlas(tree.id, { plan: later })}
            >
              {t('atlasNotYet')}
            </button>
          ) : null}
        </div>
      ) : (
        <p className="loss">{t(path ? 'atlasNoPoints' : 'atlasNoPath')}</p>
      )}
    </div>
  )
}
