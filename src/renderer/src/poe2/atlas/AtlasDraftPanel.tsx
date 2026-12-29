import {
  ATLAS_PLAN_NAME_LIMIT,
  pointsUsed,
  textWithin,
  type AtlasText,
  type AtlasTree
} from '../../../../shared/poe2/atlas'
import { useText, type TextKey } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { Button } from '../system/Button'
import { Field } from '../system/Field'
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
      className="mr-part atlas-draft"
      onSubmit={(event) => {
        event.preventDefault()
        props.onSave(draft)
      }}
    >
      <p className="mr-quiet">{t('atlasDraftHelp')}</p>
      <p role="status">
        {tree.pointsUnknown
          ? t('atlasDraftCountUnknown', { n: used })
          : t('atlasDraftCount', { n: used, total: tree.points })}
      </p>
      {over > 0 ? (
        <p className="mr-bad" role="alert">
          {t('atlasDraftOver', { n: over })}
        </p>
      ) : null}
      <p className="mr-bad" role="status">
        {refused
          ? t(REFUSED[refused.why], { n: refused.why === 'points' ? refused.short : 0 })
          : null}
      </p>
      <Field
        type="text"
        label={t('atlasPlanName')}
        maxLength={ATLAS_PLAN_NAME_LIMIT}
        value={textWithin(name, spoilers)}
        onChange={(event) =>
          props.onChange({
            ...draft,
            name: writtenName(event.target.value, name, props.planName, spoilers)
          })
        }
      />
      <div className="mr-line">
        <Button type="submit" kind="main" disabled={draft.steps.length === 0 || over > 0}>
          {t('atlasSavePlan')}
        </Button>
        <Button kind="word" onClick={props.onCancel}>
          {t('cancel')}
        </Button>
      </div>
    </form>
  )
}
