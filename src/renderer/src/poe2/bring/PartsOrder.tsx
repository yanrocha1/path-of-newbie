import { LAST_LEVEL, MOST_PARTS, type PartLevelFrom } from '../../../../shared/poe2/build'
import { useKeptBuilds } from '../build/kept-builds'
import { useText, type TextKey } from '../i18n/use-text'
import { Button, IconButton } from '../system/Button'
import { changePart, confirmOrder, leaveParts, outOfDraft, takeInstead } from './bring-parts'
import { morePartsOfList } from './kept-parts'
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
    <li className="part" data-unused={!used} data-unsure={!isSure}>
      {used ? (
        <label>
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
        <b>{level}</b>
      )}
      <span>
        {name}
        <small>
          {[t(used ? SAID[by] : 'partsUnused'), guide].filter(Boolean).join(' \u00b7 ')}
        </small>
      </span>
      {used ? null : (
        <Button kind="word" onClick={() => takeInstead(id)}>
          {t('partsUseThis')}
        </Button>
      )}
      {canLeave ? (
        <IconButton symbol="close" name={t('partsOut', { name })} onClick={() => outOfDraft(id)} />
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
      <header>
        <h2>{t('partsList')}</h2>
        <span>{t('partsInOrder')}</span>
      </header>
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
        <Button
          kind="main"
          disabled={draft.length > MOST_PARTS}
          onClick={() => void confirmOrder()}
        >
          {t('partsOrderYes')}
        </Button>
        {isEdit ? (
          <Button kind="word" onClick={morePartsOfList}>
            {t('partsAdd')}
          </Button>
        ) : null}
        <Button kind="word" onClick={leaveParts}>
          {t('partsLeave')}
        </Button>
      </div>
    </section>
  )
}
