import { useMemo, useState } from 'react'
import { findAtlasPoints, type AtlasTree } from '../../../../shared/poe2/atlas'
import { useText } from '../i18n/use-text'
import { RuledTitle } from '../screens/Panel'

const SHOWN = 12

/** Looks only in the tree it is given, which has no hidden text. */
export function AtlasSearch(props: {
  tree: AtlasTree
  chosenId: number | null
  onOpen: (id: number) => void
}): React.JSX.Element {
  const { t } = useText()
  const { tree } = props
  const [asked, setAsked] = useState('')
  const found = useMemo(() => findAtlasPoints(tree, asked), [tree, asked])
  const hides = useMemo(() => Object.values(tree.nodes).some((node) => node.hides), [tree])
  const more = found.length - SHOWN
  return (
    <>
      <RuledTitle>{t('atlasSearch')}</RuledTitle>
      <input
        type="search"
        className="atlas-search"
        aria-label={t('atlasSearch')}
        placeholder={t('atlasSearchHint')}
        value={asked}
        onChange={(event) => setAsked(event.target.value)}
      />
      <div className="named-points" lang={tree.language}>
        {found.slice(0, SHOWN).map((node) => (
          <button
            key={node.id}
            type="button"
            aria-pressed={node.id === props.chosenId}
            onClick={() => props.onOpen(node.id)}
          >
            {node.name || node.stats[0] || t('atlasHiddenName')}
          </button>
        ))}
      </div>
      <p className="muted" role="status">
        {asked.trim() && found.length === 0
          ? t('atlasSearchNone')
          : more > 0
            ? t('atlasSearchMore', { n: more })
            : null}
      </p>
      {/* Always the same words: saying it only for some searches would tell what is hidden. */}
      {hides ? <p className="muted">{t('atlasSearchHidden')}</p> : null}
    </>
  )
}
