import type { AtlasNode, AtlasTree } from '../../../../shared/poe2/atlas'
import { useText } from '../i18n/use-text'
import { useAtlasWords } from './use-atlas-words'

/** What the last point pressed is, while a route is being made: a click changes the route, not what
 *  is placed. */
export function AtlasChosenPoint(props: {
  tree: AtlasTree
  node: AtlasNode | undefined
  number: number | undefined
}): React.JSX.Element | null {
  const { t } = useText()
  const { pointTitle, effectLines } = useAtlasWords()
  const { tree, node, number } = props
  if (!node) {
    return null
  }
  return (
    <section className="mr-part" aria-live="polite" aria-label={t('chosenPoint')}>
      <h3 lang={node.name ? tree.language : undefined}>{pointTitle(node, number)}</h3>
      <ul className="mr-gives" lang={tree.textLanguage}>
        {effectLines(node).map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {node.level === undefined ? null : <p>{t('atlasLevel', { n: node.level })}</p>}
      {node.requires === undefined ? null : (
        <p>
          <b>{t('atlasRequires')}</b>{' '}
          {node.requires ? (
            <span lang={tree.textLanguage}>{node.requires}</span>
          ) : (
            t('atlasRequiresHidden')
          )}
          {node.requiresMore ? ` ${t('atlasRequiresMore')}` : null}
        </p>
      )}
      {number === undefined ? null : <p className="mr-quiet">{t('atlasInPlan', { n: number })}</p>}
      {node.point === 'choice' ? <p className="mr-quiet">{t('atlasChangesFree')}</p> : null}
    </section>
  )
}
