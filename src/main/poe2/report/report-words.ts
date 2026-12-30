import type { Poe2ReportKind, Poe2ReportScreen } from '../../../shared/poe2/report'
import {
  REPORT_KIND_NAMES,
  REPORT_SCREEN_NAMES
} from '../../../shared/poe2/report/report-screens.ts'

type Words = {
  lang: string
  title: string
  kind: string
  kinds: Record<Poe2ReportKind, string>
  happened: Record<Poe2ReportKind, string>
  item: string
  noAnswer: string
  about: string
  version: string
  system: string
  memory: (total: string, free: string, app: string) => string
  screen: string
  screens: Record<Poe2ReportScreen, string>
  language: string
  languageName: string
  ai: string
  errors: string
  noErrors: string
  inWindow: string
  build: string
  noBuild: string
  buildCode: string
  conversation: string
  noConversation: string
  person: string
  image: string
  cut: string
}

const namesIn = <Name extends string>(
  names: Readonly<Record<Name, Readonly<Record<'pt' | 'en', string>>>>,
  language: 'pt' | 'en'
): Record<Name, string> =>
  Object.fromEntries(
    Object.entries<Readonly<Record<'pt' | 'en', string>>>(names).map(([name, said]) => [
      name,
      said[language]
    ])
  ) as Record<Name, string>
const screensIn = (language: 'pt' | 'en') => namesIn(REPORT_SCREEN_NAMES, language)
const kindsIn = (language: 'pt' | 'en') => namesIn(REPORT_KIND_NAMES, language)

export const REPORT_WORDS: Record<'pt' | 'en', Words> = {
  pt: {
    lang: 'pt-BR',
    title: 'Relato de problema',
    kind: 'Tipo',
    kinds: kindsIn('pt'),
    happened: { broken: 'O que aconteceu', number: 'Qual número está errado', idea: 'A ideia' },
    item: 'Último item copiado',
    noAnswer: '(não respondido)',
    about: 'O app e o computador',
    version: 'Versão do app',
    system: 'Sistema',
    memory: (total, free, app) =>
      `Memória: ${total} GB, ${free} GB livres, ${app} GB usados pelo app`,
    screen: 'Tela aberta',
    screens: screensIn('pt'),
    language: 'Idioma',
    languageName: 'Português',
    ai: 'IA escolhida',
    errors: 'Últimos erros do app',
    noErrors: 'Nenhum erro guardado.',
    inWindow: 'nesta janela',
    build: 'Build',
    noBuild: 'Nenhuma build guardada.',
    buildCode: '[código de build]',
    conversation: 'Conversa',
    noConversation: 'Nenhuma: a conversa na tela era nova.',
    person: 'Pessoa',
    image: 'Print',
    cut: 'Onde aparece [***], o app cortou algo pessoal.'
  },
  en: {
    lang: 'en',
    title: 'Problem report',
    kind: 'Kind',
    kinds: kindsIn('en'),
    happened: { broken: 'What happened', number: 'Which number is wrong', idea: 'The idea' },
    item: 'Last copied item',
    noAnswer: '(not answered)',
    about: 'The app and the computer',
    version: 'App version',
    system: 'System',
    memory: (total, free, app) => `Memory: ${total} GB, ${free} GB free, ${app} GB used by the app`,
    screen: 'Open screen',
    screens: screensIn('en'),
    language: 'Language',
    languageName: 'English',
    ai: 'Chosen AI',
    errors: 'Latest app errors',
    noErrors: 'No errors kept.',
    inWindow: 'in this window',
    build: 'Build',
    noBuild: 'No build kept.',
    buildCode: '[build code]',
    conversation: 'Conversation',
    noConversation: 'None: the conversation on screen was new.',
    person: 'Person',
    image: 'Screenshot',
    cut: 'Where [***] appears, the app cut something personal.'
  }
}

/** What the person told, out of the text of a report; all of it when they changed its titles. */
export function happenedIn(text: string, kind: Poe2ReportKind): string {
  for (const words of Object.values(REPORT_WORDS)) {
    const [, told] = text.split(`\n${words.happened[kind].toUpperCase()}\n`)
    if (told !== undefined) {
      const answer = told.split(`\n\n${words.about.toUpperCase()}\n`)[0]!.trim()
      return answer === words.noAnswer ? '' : answer
    }
  }
  return text
}
