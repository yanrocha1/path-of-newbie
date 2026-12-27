import type { FileAnswer, VersionState } from '../../../../shared/poe2/app-version'
import type { TextKey } from '../i18n/use-text'

type Offer = NonNullable<VersionState['offer']>

/** The news in the language of the app, or in the one there is. */
export function notesFor({ notes }: Offer, language: 'pt' | 'en'): readonly string[] {
  const other = language === 'pt' ? 'en' : 'pt'
  return notes[language].length > 0 ? notes[language] : notes[other]
}

export const FILE_TEXT: Readonly<Record<Exclude<FileAnswer, 'cancelled'>, TextKey>> = {
  right: 'versionFileRight',
  wrong: 'versionFileWrong',
  unreadable: 'versionFileUnreadable'
}
