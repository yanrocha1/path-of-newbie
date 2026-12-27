import type { AtlasAside, AtlasShownStep, AtlasTree } from '../../../../shared/poe2/atlas'
import { useTreeProgress } from '../atlas/atlas-progress'
import { useAtlasWords } from '../atlas/use-atlas-words'
import { useText } from '../i18n/use-text'

export type AtlasStepLine = {
  readonly step: AtlasShownStep
  /** Why it changes nothing, when it does not. */
  readonly aside?: AtlasAside['why']
}

function Step(props: AtlasStepLine & { tree: AtlasTree; past: boolean }): React.JSX.Element | null {
  const { t } = useText()
  const { tree, step, aside, past } = props
  const { placed, options } = useTreeProgress(tree.id)
  const { pointTitle } = useAtlasWords()
  const node = tree.nodes[String(step.point)]
  if (!node) {
    return null
  }
  const { reason, gate } = step
  const at = node.options.findIndex(({ id }) => id === step.option)
  const option = node.options[at]
  const chosenAt =
    !past && placed.includes(node.id)
      ? node.options.findIndex(({ id }) => id === options[String(node.id)])
      : -1
  const lines = [
    option
      ? `${t('atlasChooseOption')} ${option.name || t('atlasOptionHidden', { n: at + 1 })}`
      : null,
    option && chosenAt !== -1 && chosenAt !== at
      ? t('atlasChoseOther', {
          option: node.options[chosenAt]?.name || t('atlasOption', { n: chosenAt + 1 })
        })
      : null,
    aside ? t(aside === 'in-route' ? 'atlasAsideInRoute' : 'atlasAsideOption') : null,
    gate === null ? null : `${t('atlasGateBefore')} ${gate || t('atlasGateUnread')}`,
    reason === null ? null : `${t('atlasReason')} ${reason || t('atlasReasonHidden')}`
  ]
  return (
    <li>
      <b>{pointTitle(node)}</b>
      {lines.map((line) => (line ? <small key={line}>{line}</small> : null))}
    </li>
  )
}

/** The steps as the card tells them. In a `past` one, nothing of what the person has today. */
export function AtlasSteps(props: {
  tree: AtlasTree
  lines: readonly AtlasStepLine[]
  past: boolean
}): React.JSX.Element {
  const { tree, lines, past } = props
  return (
    <ol className="atlas-steps">
      {lines.map((line) => (
        <Step key={line.step.point} tree={tree} past={past} {...line} />
      ))}
    </ol>
  )
}
