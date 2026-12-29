import { useState } from 'react'
import type { AtlasShownPart, AtlasTree } from '../../../../shared/poe2/atlas'
import { postponed } from '../../../../shared/poe2/atlas-tools/route-maker'
import { useText } from '../i18n/use-text'
import { Button } from '../system/Button'
import type { AtlasProgress } from './atlas-progress'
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
    <div className="mr-part">
      {title || count > 1 ? <h3>{title || place}</h3> : null}
      {title && count > 1 ? <p className="mr-quiet">{place}</p> : null}
      {opinion ? <p className="mr-quiet">{t('atlasOpinion')}</p> : null}
      {goal ? <p>{t('atlasGoal', { goal })}</p> : null}
      {why.length > 0 ? <p>{t('atlasWhy', { why: whyWords(why) })}</p> : null}
      {warning === null ? null : (
        <p>
          <b className="mr-bad">{t('atlasWarning')}</b> {warning || t('atlasWarningHidden')}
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
    <section className="mr-part ar-gate" aria-label={t('atlasGate')}>
      <p className="mr-quiet">
        {props.about ? t('atlasGateOnWay', { point: props.about }) : t('atlasGate')}
      </p>
      <h3>{props.question || t('atlasGateHidden')}</h3>
      <div className="mr-line">
        <Button onClick={props.onYes}>{t('atlasGateYes')}</Button>
        <Button kind="word" onClick={() => setWaiting(true)}>
          {t('atlasGateNo')}
        </Button>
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
