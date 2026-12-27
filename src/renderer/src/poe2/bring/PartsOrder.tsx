import { LAST_LEVEL, MOST_PARTS, type PartLevelFrom } from '../../../../shared/poe2/build'
import { useKeptBuilds } from '../build/kept-builds'
import { useText, type TextKey } from '../i18n/use-text'
import { Icon } from '../shell/Icon'
import {
  changePart,
  confirmOrder,
  leaveParts,
  morePartsOfList,
  outOfDraft,
  takeInstead
} from './bring-parts'
import { useBring } from './bring-state'
import { guideBeside, type DraftPart } from './parts-draft'
import '../styles/poe2-parts.css'

const SAID: Record<PartLevelFrom, TextKey> = {
  file: 'partsByFile',
  name: 'partsByName',
  points: 'partsByPoints',
  person: 'partsByPerson'
}

function Part(props: { part: DraftPart; guide: string; canLeave: boolean }): React.JSX.Element {
  const { part, guide, canLeave } = props
  const { id, name, level, by, isSure, used } = part
  const { t } = useText()
  return (
    <li className={used ? 'part' : 'part unused'} data-unsure={!isSure}>
      {used ? (
        <label>
          <small>{t('partsLevel')}</small>
          <input
            type="number"
            min={1}
            max={LAST_LEVEL}
            aria-label={t('partsLevelOf', { name })}
            defaultValue={level}
            onChange={({ target }) => {
              const said = target.valueAsNumber
              if (Number.isInteger(said) && said >= 1 && said <= LAST_LEVEL) {
                changePart(id, { level: said, by: 'person', isSure: true })
              }
            }}
            // What is no level goes back to the one that counts.
            onBlur={({ target }) => {
              target.value = String(level)
            }}
          />
        </label>
      ) : (
        <label>
          <small>{t('partsLevel')}</small>
          <b>{level}</b>
        </label>
      )}
      <span>
        <b>{name}</b>
        <small>
          {[t(used ? SAID[by] : 'partsUnused'), guide].filter(Boolean).join(' \u00b7 ')}
        </small>
      </span>
      {used ? null : (
        <button type="button" className="action" onClick={() => takeInstead(id)}>
          {t('partsUseThis')}
        </button>
      )}
      {canLeave ? (
        <button
          type="button"
          className="part-out"
          aria-label={t('partsOut', { name })}
          title={t('partsOut', { name })}
          onClick={() => outOfDraft(id)}
        >
          <Icon name="close" size={16} />
        </button>
      ) : null}
    </li>
  )
}

/** The phases in their order, each with its level and how it is known; one press says it is right. */
export function PartsOrder(): React.JSX.Element {
  const { t } = useText()
  const { draft, into, drop } = useBring()
  const isKept = useKeptBuilds(({ kept }) => kept.some(({ id, current }) => id === into && current))
  const isEdit = isKept && drop.length === 0
  const inUse = draft.filter(({ used }) => used).length
  return (
    <section className="parts" aria-label={t('partsList')}>
      <ol>
        {draft.map((part) => (
          <Part
            key={part.id}
            part={part}
            guide={guideBeside(part, draft)}
            canLeave={!part.used || inUse > 1}
          />
        ))}
      </ol>
      <div className="parts-end">
        <button
          type="button"
          className="primary"
          disabled={draft.length > MOST_PARTS}
          onClick={() => void confirmOrder()}
        >
          {t('partsOrderYes')}
        </button>
        {isEdit ? (
          <button type="button" className="action" onClick={morePartsOfList}>
            {t('partsAdd')}
          </button>
        ) : null}
        <button type="button" className="action" onClick={leaveParts}>
          {t('partsLeave')}
        </button>
      </div>
    </section>
  )
}
