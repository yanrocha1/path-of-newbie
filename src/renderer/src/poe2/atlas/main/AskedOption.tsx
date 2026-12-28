import { create } from 'zustand'
import { useText } from '../../i18n/use-text'
import { Button, IconButton } from '../../system/Button'
import { useAtlasWords } from '../use-atlas-words'
import { choose } from './mark-point'
import type { MainAtlas } from './use-main-atlas'

/** Until the app closes: whoever said "not now" is not asked at each visit. */
const useLater = create<{ points: readonly number[] }>(() => ({ points: [] }))

/** The game says that a point was taken and never with which option, so the app asks, aside: the next
 *  step does not wait for it. */
export function AskedOption(props: {
  atlas: MainAtlas
  onOpen: (id: number) => void
}): React.JSX.Element | null {
  const { t } = useText()
  const { pointTitle } = useAtlasWords()
  const { tree, unsaid, steps, numbers } = props.atlas
  const later = useLater((state) => state.points)
  const node = tree.nodes[String(unsaid.find((id) => !later.includes(id)))]
  const asked = steps.find(({ point }) => point === node?.id)?.option
  const at = node?.options.findIndex(({ id }) => id === asked) ?? -1
  if (!node || !asked || at === -1) {
    return null
  }
  return (
    <section className="ar-asked" aria-label={t('atlasOptionsPlaced')}>
      <p>{t('atlasTookThis', { point: pointTitle(node, numbers.get(node.id)), n: at + 1 })}</p>
      <IconButton
        symbol="close"
        name={t('atlasAskLater')}
        onClick={() => useLater.setState({ points: [...later, ...unsaid] })}
      />
      <div className="mr-line">
        <Button onClick={() => choose(tree, node.id, asked)}>{t('atlasTookYes')}</Button>
        <Button kind="word" onClick={() => props.onOpen(node.id)}>
          {t('atlasTookOther')}
        </Button>
      </div>
    </section>
  )
}
