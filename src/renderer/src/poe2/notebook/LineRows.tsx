import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { oneLine } from '../../../../shared/poe2/notebook'
import { useText } from '../i18n/use-text'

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
      data-settings-row=""
      className="flex flex-wrap items-center gap-3 py-3"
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
      <Input
        className="h-8 min-w-48 flex-1 select-text"
        aria-label={props.label}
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
      <Button type="submit" variant="outline-strong" size="sm" disabled={!written}>
        {t('noteSave')}
      </Button>
      {props.onCancel ? (
        <Button type="button" variant="ghost" size="sm" onClick={props.onCancel}>
          {t('cancel')}
        </Button>
      ) : null}
      {refused === null ? null : (
        <p role="status" className="basis-full text-settings-detail text-muted-foreground">
          {refused}
        </p>
      )}
    </form>
  )
}

export const Told = ({ children }: { children: React.ReactNode }): React.JSX.Element => (
  <p role="status" data-settings-row="" className="py-3 text-settings-detail text-muted-foreground">
    {children}
  </p>
)

/** Words on the left and what is done with them on the right. */
export function LineRow(props: {
  line: string
  isNew?: boolean
  children: React.ReactNode
}): React.JSX.Element {
  const { t } = useText()
  return (
    <div data-settings-row="" className="flex flex-wrap items-center gap-x-3.5 gap-y-2 py-2.5">
      <p className="min-w-0 flex-1 basis-60 text-sm wrap-anywhere select-text">
        {props.line}
        {props.isNew ? (
          <span
            data-slot="badge"
            className="ml-2 rounded-full border border-border px-2 py-px text-xs text-primary select-none"
          >
            {t('noteIsNew')}
          </span>
        ) : null}
      </p>
      <span className="ml-auto flex gap-3">{props.children}</span>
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
              variant="ghost"
              size="sm"
              aria-label={`${t('noteEdit')}: ${text}`}
              onClick={() => setEditing(id)}
            >
              {t('noteEdit')}
            </Button>
            <Button
              variant="ghost"
              size="sm"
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
