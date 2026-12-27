import { useEffect, useMemo } from 'react'
import { NotebookPen } from 'lucide-react'
import { Switch } from '@/components/ui/switch'
import { SettingsGroup } from '@/components/settings/section-layout/SettingsGroup'
import {
  ASK_LETTERS,
  MOST_ASKS,
  NOTE_KINDS,
  NOTE_LETTERS,
  notesOf,
  type NoteKind
} from '../../../../../shared/poe2/notebook'
import {
  changeAsk,
  changeNote,
  eraseNotes,
  keepAsk,
  keepNotes,
  notesSeen,
  type Kept
} from '../../chat/notebook'
import { useText, type TextKey } from '../../i18n/use-text'
import { CharacterRows } from '../../notebook/CharacterRows'
import { useLearning } from '../../notebook/learn'
import { FoundLines, LearnRow } from '../../notebook/LearnRow'
import { LineField, LineRows, Told } from '../../notebook/LineRows'
import { RepeatedAsks } from '../../notebook/RepeatedAsks'
import { updatePreferences, usePoe2Preferences } from '../../preferences/preferences-store'
import { ConfirmButton, OptionRow, RowIcon } from '../rows'

const TITLES: Record<NoteKind, TextKey> = {
  play: 'notesPlay',
  prefer: 'notesPrefer',
  bothered: 'notesBothered'
}

function useNotes() {
  const notes = usePoe2Preferences((state) => state.notes)
  const noteAbout = usePoe2Preferences((state) => state.noteAbout)
  return useMemo(() => notesOf({ notes, noteAbout }), [notes, noteAbout])
}

function AboutYou(): React.JSX.Element {
  const { t } = useText()
  const notes = useNotes()
  const learns = usePoe2Preferences((state) => state.learns)
  const why = (kept: Kept): string | null =>
    kept === 'kept' ? null : t(kept === 'full' ? 'notebookFull' : 'noteNeverKept')
  const isChoosing = useLearning((state) => state.now.is === 'found')
  // Seen here once, they are no longer new the next time.
  useEffect(() => () => notesSeen(notesOf(usePoe2Preferences.getState()).map(({ id }) => id)), [])
  return (
    <>
      <SettingsGroup title={t('notebookTitle')} description={t('notebookText')}>
        <OptionRow
          icon={<RowIcon icon={NotebookPen} />}
          label={t('notesAlone')}
          labelId="notes-alone"
          text={t('notesAloneText')}
        >
          <Switch
            aria-labelledby="notes-alone"
            checked={learns}
            onCheckedChange={(on) => updatePreferences({ learns: on })}
          />
        </OptionRow>
        <LearnRow />
      </SettingsGroup>
      <FoundLines />
      {NOTE_KINDS.map((kind) => {
        const own = notes.filter((note) => note.kind === kind)
        return own.length === 0 ? null : (
          <SettingsGroup key={kind} title={t(TITLES[kind])}>
            <LineRows
              lines={own}
              letters={NOTE_LETTERS}
              onChange={(id, words) => why(changeNote(id, words))}
            />
          </SettingsGroup>
        )
      })}
      <SettingsGroup>
        {notes.length === 0 && !isChoosing ? (
          <Told>{t(learns ? 'notebookEmpty' : 'notebookEmptyOff')}</Told>
        ) : null}
        <LineField
          label={t('noteAdd')}
          value=""
          example={t('noteNew')}
          letters={NOTE_LETTERS}
          onSave={(line) => why(keepNotes([line]))}
        />
        {notes.length > 0 ? (
          <div data-settings-row="" className="flex flex-wrap justify-end gap-3 py-3">
            <ConfirmButton
              label={t('notesEraseAll')}
              confirm={t('notesEraseAllYes')}
              onConfirm={eraseNotes}
            />
          </div>
        ) : null}
      </SettingsGroup>
    </>
  )
}

/** Who the person is for the AI, and the phrases they always use. */
export function NotebookPage(): React.JSX.Element {
  const { t } = useText()
  const asks = usePoe2Preferences((state) => state.asks)
  return (
    <>
      <SettingsGroup title={t('myCharacters')} description={t('charactersText')}>
        <CharacterRows />
      </SettingsGroup>
      <AboutYou />
      <SettingsGroup title={t('asksTitle')} description={t('asksText')}>
        {asks.length === 0 ? <Told>{t('asksEmpty')}</Told> : null}
        <LineRows
          lines={asks.map((text) => ({ id: text, text }))}
          letters={ASK_LETTERS}
          onChange={(id, words) => {
            changeAsk(asks.indexOf(id), words)
            return null
          }}
        />
        <RepeatedAsks />
        {asks.length >= MOST_ASKS ? (
          <Told>{t('asksFull')}</Told>
        ) : (
          <LineField
            label={t('askAdd')}
            value=""
            example={t('askNew')}
            letters={ASK_LETTERS}
            onSave={(words) => {
              keepAsk(words)
              return null
            }}
          />
        )}
      </SettingsGroup>
    </>
  )
}
