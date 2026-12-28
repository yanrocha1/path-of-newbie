import {
  optionsApart,
  type AtlasNode,
  type AtlasShownPart,
  type AtlasTree
} from '../../../../shared/poe2/atlas'
import { useText } from '../i18n/use-text'
import type { AtlasProgress } from './atlas-progress'
import { useAtlasWords } from './use-atlas-words'

type Apart = {
  tree: AtlasTree
  progress: Pick<AtlasProgress, 'placed' | 'options'>
  parts: readonly AtlasShownPart[]
  numbers: ReadonlyMap<number, number>
  onOpen: (id: number) => void
}

export const pointsApart = ({ tree, progress, parts }: Omit<Apart, 'numbers' | 'onOpen'>) =>
  optionsApart(
    tree,
    parts.flatMap((part) => part.steps),
    progress
  )

/** One line for each point with another option than the route asks for. */
export function ApartLines(props: Apart): React.JSX.Element {
  const { t } = useText()
  const { pointTitle } = useAtlasWords()
  const optionName = (node: AtlasNode, id: string): string => {
    const at = node.options.findIndex((option) => option.id === id)
    return node.options[at]?.name || t('atlasOption', { n: at + 1 })
  }
  return (
    <div className="named-points">
      {pointsApart(props).map(({ point, asked, chosen }) => {
        const node = props.tree.nodes[String(point)]
        return node ? (
          <button key={point} type="button" onClick={() => props.onOpen(point)}>
            {t('atlasOptionApartLine', {
              point: pointTitle(node, props.numbers.get(point)),
              asked: optionName(node, asked),
              chosen: optionName(node, chosen)
            })}
          </button>
        ) : null
      })}
    </div>
  )
}

/** The route goes on, but the person must know they chose something else than it asks for. */
export function OptionsApart(props: Apart): React.JSX.Element | null {
  const { t } = useText()
  return pointsApart(props).length === 0 ? null : (
    <section aria-label={t('atlasOptionApart')}>
      <p className="atlas-warning">
        <b>{t('atlasOptionApart')}</b>
      </p>
      <ApartLines {...props} />
    </section>
  )
}
