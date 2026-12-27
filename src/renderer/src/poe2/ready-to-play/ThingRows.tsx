import { useId } from 'react'
import { useText } from '../i18n/use-text'
import { chooseGameFolder } from '../live/live-store'
import { useDialog } from '../shell/dialog'
import { Icon } from '../shell/Icon'
import { asksFolder, thingNote } from './thing-note'
import { THINGS, type Known, type ThingId } from './things'
import '../styles/poe2-ready-to-play.css'

export type ThingRow = {
  readonly id: ThingId
  readonly isOn: boolean
}

function Row(props: {
  row: ThingRow
  known: Known
  isFailed: boolean
  disabled: boolean
  onTurn: (id: ThingId, on: boolean) => void
}): React.JSX.Element {
  const texts = useText()
  const { t } = texts
  const { open } = useDialog()
  const label = useId()
  const { row, known, isFailed, disabled } = props
  const { icon, name, gain, more } = THINGS[row.id]
  const note = thingNote(texts, row.id, known)
  return (
    <li className="ready-row" data-on={row.isOn}>
      <Icon name={icon} size={24} />
      <div>
        <div className="ready-name">
          <b id={label}>{t(name)}</b>
          {more.length > 0 ? (
            <button
              type="button"
              aria-label={t('readyMoreOf', { name: t(name) })}
              onClick={() =>
                open({
                  title: t(name),
                  body: (
                    <div className="ready-more">
                      {more.map((key) => (
                        <p key={key}>{t(key)}</p>
                      ))}
                    </div>
                  )
                })
              }
            >
              {t('readyMore')}
            </button>
          ) : null}
        </div>
        <p id={`${label}-gain`}>{t(gain)}</p>
        {isFailed ? (
          <p role="alert" className="loss">
            {t('readyFailed')}
          </p>
        ) : note ? (
          <div className="ready-note">
            <p id={`${label}-note`}>{note}</p>
            {asksFolder(row.id, known) ? (
              <button type="button" onClick={() => void chooseGameFolder()}>
                {t('liveChooseFolder')}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
      <button
        type="button"
        role="switch"
        className="ready-switch"
        aria-checked={row.isOn}
        aria-labelledby={label}
        aria-describedby={`${label}-gain ${label}-note`}
        disabled={disabled}
        onClick={() => props.onTurn(row.id, !row.isOn)}
      />
    </li>
  )
}

export function ThingRows(props: {
  rows: readonly ThingRow[]
  known: Known
  failed: readonly ThingId[]
  disabled?: boolean
  onTurn: (id: ThingId, on: boolean) => void
}): React.JSX.Element {
  const { rows, known, failed, disabled = false, onTurn } = props
  return (
    <ul className="ready-rows">
      {rows.map((row) => (
        <Row
          key={row.id}
          row={row}
          known={known}
          isFailed={failed.includes(row.id)}
          disabled={disabled}
          onTurn={onTurn}
        />
      ))}
    </ul>
  )
}
