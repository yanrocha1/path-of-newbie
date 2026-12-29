import { useText } from '../i18n/use-text'
import { chooseGameFolder } from '../live/live-store'
import { useDialog } from '../shell/dialog'
import { Button } from '../system/Button'
import { SettingGroup, SettingRow } from '../system/Settings'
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
  const { row, known, isFailed, disabled } = props
  const { icon, name, gain, more } = THINGS[row.id]
  const note = thingNote(texts, row.id, known)
  return (
    <SettingRow
      symbol={icon}
      name={t(name)}
      text={
        <>
          {t(gain)}
          {note && !isFailed ? <em>{note}</em> : null}
        </>
      }
      problem={isFailed ? t('readyFailed') : null}
      on={row.isOn}
      disabled={disabled}
      onChange={(on) => props.onTurn(row.id, on)}
    >
      {note && !isFailed && asksFolder(row.id, known) ? (
        <Button onClick={() => void chooseGameFolder()}>{t('liveChooseFolder')}</Button>
      ) : null}
      {more.length > 0 ? (
        <Button
          kind="word"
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
        </Button>
      ) : null}
    </SettingRow>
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
    <SettingGroup>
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
    </SettingGroup>
  )
}
