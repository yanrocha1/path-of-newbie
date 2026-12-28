import {
  optionsApart,
  type AtlasNode,
  type AtlasShownPart,
  type AtlasTree
} from '../../../../shared/poe2/atlas'
import { useText } from '../i18n/use-text'
import { Button } from '../system/Button'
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
    <div className="mr-line">
      {pointsApart(props).map(({ point, asked, chosen }) => {
        const node = props.tree.nodes[String(point)]
        return node ? (
          <Button key={point} onClick={() => props.onOpen(point)}>
            {t('atlasOptionApartLine', {
              point: pointTitle(node, props.numbers.get(point)),
              asked: optionName(node, asked),
              chosen: optionName(node, chosen)
            })}
          </Button>
        ) : null
      })}
    </div>
  )
}
