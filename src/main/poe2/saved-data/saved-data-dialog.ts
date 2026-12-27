import { readFile } from 'node:fs/promises'
import { app, dialog } from 'electron'
import { companionChoices, savedChoicesFile } from '../../../shared/poe2/companion-choices'
import { POE2_APP_IDENTITY } from '../../../shared/poe2/app-identity'
import type { Decision, Worry } from './open-saved-data'
import { at, CHOICES_FILE } from './saved-files'

type Words = {
  readonly title: string
  readonly text: string
  readonly answers: readonly [string, ...string[]]
}

const WORDS: Readonly<Record<'pt' | 'en', Readonly<Record<Worry, Words>>>> = {
  pt: {
    'newer-data': {
      title: 'Seus dados são de uma versão mais nova',
      text: 'Eles foram salvos pela versão {version}, e esta é a {mine}. Instale a mais nova para ter tudo. Se abrir assim mesmo, guardo uma cópia antes, e o que esta versão não entender fica de lado.',
      answers: ['Fechar', 'Abrir assim mesmo']
    },
    'no-room': {
      title: 'Falta espaço no disco',
      text: 'Não consegui guardar uma cópia dos seus dados antes de abrir a versão nova. Libere espaço e tente de novo.',
      answers: ['Tentar de novo', 'Abrir sem a cópia', 'Fechar']
    },
    'not-copied': {
      title: 'Não consegui copiar seus dados',
      text: 'Antes de abrir a versão nova, guardo uma cópia de tudo. Outro programa, como o antivírus ou o OneDrive, pode estar usando um arquivo.',
      answers: ['Tentar de novo', 'Abrir sem a cópia', 'Fechar']
    },
    held: {
      title: 'Um arquivo seu está preso',
      text: 'Outro programa, como o antivírus ou o OneDrive, está usando um arquivo do app. Espere um pouco e tente de novo.',
      answers: ['Tentar de novo', 'Abrir assim mesmo', 'Fechar']
    }
  },
  en: {
    'newer-data': {
      title: 'Your data is from a newer version',
      text: 'It was saved by version {version}, and this is {mine}. Install the newer one to have everything. If you open it anyway, I keep a copy first, and what this version does not understand is set aside.',
      answers: ['Close', 'Open anyway']
    },
    'no-room': {
      title: 'The disk is full',
      text: 'I could not keep a copy of your data before opening the new version. Free some space and try again.',
      answers: ['Try again', 'Open without the copy', 'Close']
    },
    'not-copied': {
      title: 'I could not copy your data',
      text: 'Before opening the new version, I keep a copy of everything. Another program, such as an antivirus or OneDrive, may be using a file.',
      answers: ['Try again', 'Open without the copy', 'Close']
    },
    held: {
      title: 'One of your files is in use',
      text: 'Another program, such as an antivirus or OneDrive, is using a file of the app. Wait a little and try again.',
      answers: ['Try again', 'Open anyway', 'Close']
    }
  }
}

const DECISIONS: Readonly<Record<Worry, readonly Decision[]>> = {
  'newer-data': ['close', 'open'],
  'no-room': ['again', 'open', 'close'],
  'not-copied': ['again', 'open', 'close'],
  held: ['again', 'open', 'close']
}

async function language(folder: string): Promise<'pt' | 'en'> {
  const saved = await readFile(at(folder, CHOICES_FILE), 'utf8').then(savedChoicesFile, () => null)
  return saved
    ? companionChoices(saved).language
    : app.getLocale().toLowerCase().startsWith('pt')
      ? 'pt'
      : 'en'
}

/** The app's own window is not there yet, so the system's asks. Closing it decides nothing risky. */
export async function askAboutSavedData(
  folder: string,
  worry: Worry,
  version: string | null
): Promise<Decision> {
  const { title, text, answers } = WORDS[await language(folder)][worry]
  const decisions = DECISIONS[worry]
  const { response } = await dialog.showMessageBox({
    type: 'warning',
    title: POE2_APP_IDENTITY.displayName,
    message: title,
    detail: text.replace('{version}', version ?? '').replace('{mine}', POE2_APP_IDENTITY.version),
    buttons: [...answers],
    defaultId: 0,
    cancelId: decisions.indexOf('close'),
    noLink: true
  })
  return decisions[response] ?? 'close'
}
