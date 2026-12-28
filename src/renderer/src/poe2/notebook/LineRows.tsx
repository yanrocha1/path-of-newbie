import { useState } from 'react'
import { oneLine } from '../../../../shared/poe2/notebook'
import { useText } from '../i18n/use-text'
import { Button } from '../system/Button'
import { Field } from '../system/Field'
import { SettingNote } from '../system/Settings'

export function LineField(props: {
  label: string
  value: string
  example?: string
  letters: number
  /** Why it was not kept: the words then stay in the field. */
  onSave: (words: string) => string | null
  onCancel?: () => void
}): React.JSX.Element {
  const { t } = useText()
  const [words, setWords] = useState(props.value)
  const [refused, setRefused] = useState<string | null>(null)
  const written = oneLine(words, props.letters)
  return (
    <form
      className="po-setting settings-write"
      onSubmit={(event) => {
        event.preventDefault()
        if (written) {
          const why = props.onSave(written)
          setRefused(why)
          if (why === null) {
            setWords('')
          }
        }
      }}
    >
      <Field
        label={props.label}
        labelHidden
        placeholder={props.example}
        maxLength={props.letters}
        // eslint-disable-next-line jsx-a11y/no-autofocus -- asked for by the button just pressed
        autoFocus={props.onCancel !== undefined}
        value={words}
        onChange={(event) => setWords(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && props.onCancel) {
            event.preventDefault()
            event.stopPropagation()
            props.onCancel()
          }
        }}
      />
      <Button type="submit" disabled={!written}>
        {t('noteSave')}
      </Button>
      {props.onCancel ? (
        <Button type="button" kind="word" onClick={props.onCancel}>
          {t('cancel')}
        </Button>
      ) : null}
      {refused === null ? null : <p role="status">{refused}</p>}
    </form>
  )
}

export const Told = ({ children }: { children: React.ReactNode }): React.JSX.Element => (
  <SettingNote role="status">{children}</SettingNote>
)

/** Words on the left and what is done with them on the right. */
export function LineRow(props: {
  line: string
  isNew?: boolean
  children: React.ReactNode
}): React.JSX.Element {
  const { t } = useText()
  return (
    <div className="po-setting">
      <div className="settings-line">
        {props.line}
        {props.isNew ? <em className="settings-in-use">{t('noteIsNew')}</em> : null}
      </div>
      <div className="po-setting-end">{props.children}</div>
    </div>
  )
}

export type Line = { readonly id: string; readonly text: string; readonly isNew?: boolean }

/** Lines to read, correct and erase. */
export function LineRows(props: {
  lines: readonly Line[]
  letters: number
  onChange: (id: string, words: string | null) => string | null
}): React.JSX.Element {
  const { t } = useText()
  const [editing, setEditing] = useState<string | null>(null)
  return (
    <>
      {props.lines.map(({ id, text, isNew }) =>
        id === editing ? (
          <LineField
            key={id}
            label={t('noteEdit')}
            value={text}
            letters={props.letters}
            onSave={(words) => {
              const why = props.onChange(id, words)
              if (why === null) {
                setEditing(null)
              }
              return why
            }}
            onCancel={() => setEditing(null)}
          />
        ) : (
          <LineRow key={id} line={text} isNew={isNew}>
            <Button
              kind="word"
              aria-label={`${t('noteEdit')}: ${text}`}
              onClick={() => setEditing(id)}
            >
              {t('noteEdit')}
            </Button>
            <Button
              kind="word"
              aria-label={`${t('noteErase')}: ${text}`}
              onClick={() => props.onChange(id, null)}
            >
              {t('noteErase')}
            </Button>
          </LineRow>
        )
      )}
    </>
  )
}
