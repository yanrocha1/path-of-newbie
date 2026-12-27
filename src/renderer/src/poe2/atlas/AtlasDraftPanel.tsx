import {
  ATLAS_PLAN_NAME_LIMIT,
  pointsUsed,
  textWithin,
  type AtlasText,
  type AtlasTree
} from '../../../../shared/poe2/atlas'
import { useText, type TextKey } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { RuledTitle } from '../screens/Panel'
import { writtenName, type AtlasDraft, type DraftRefusal } from './atlas-draft'

const REFUSED: Record<DraftRefusal['why'], TextKey> = {
  placed: 'atlasDraftPlaced',
  path: 'atlasNoPath',
  points: 'atlasDraftShort'
}

export function AtlasDraftPanel(props: {
  tree: AtlasTree
  draft: AtlasDraft
  /** Of the plan being edited. */
  planName: AtlasText | undefined
  placed: readonly number[]
  onChange: (draft: AtlasDraft) => void
  onSave: (draft: AtlasDraft) => void
  onCancel: () => void
}): React.JSX.Element {
  const { t } = useText()
  const { tree, draft, placed } = props
  const { refused } = draft
  const spoilers = usePoe2Preferences((state) => state.spoilers)
  const name = draft.name ?? props.planName
  const used = pointsUsed(tree, [...placed, ...draft.steps])
  const over = used - tree.points
  return (
    <form
      className="atlas-draft"
      onSubmit={(event) => {
        event.preventDefault()
        props.onSave(draft)
      }}
    >
      <RuledTitle>{t('atlasDraftTitle')}</RuledTitle>
      <p className="muted">{t('atlasDraftHelp')}</p>
      <p role="status">
        {tree.pointsUnknown
          ? t('atlasDraftCountUnknown', { n: used })
          : t('atlasDraftCount', { n: used, total: tree.points })}
      </p>
      {over > 0 ? (
        <p className="loss" role="alert">
          {t('atlasDraftOver', { n: over })}
        </p>
      ) : null}
      <p className="loss" role="status">
        {refused
          ? t(REFUSED[refused.why], { n: refused.why === 'points' ? refused.short : 0 })
          : null}
      </p>
      <input
        type="text"
        aria-label={t('atlasPlanName')}
        placeholder={t('atlasPlanName')}
        maxLength={ATLAS_PLAN_NAME_LIMIT}
        value={textWithin(name, spoilers)}
        onChange={(event) =>
          props.onChange({
            ...draft,
            name: writtenName(event.target.value, name, props.planName, spoilers)
          })
        }
      />
      <div className="buttons">
        <button type="submit" className="primary" disabled={draft.steps.length === 0 || over > 0}>
          {t('atlasSavePlan')}
        </button>
        <button type="button" className="quiet" onClick={props.onCancel}>
          {t('cancel')}
        </button>
      </div>
    </form>
  )
}
