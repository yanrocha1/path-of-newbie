import type { Poe2ReportKind, Poe2ReportScreen } from '../../../shared/poe2/report'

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

export const REPORT_WORDS: Record<'pt' | 'en', Words> = {
  pt: {
    lang: 'pt-BR',
    title: 'Relato de problema',
    kind: 'Tipo',
    kinds: { broken: 'Algo quebrou', number: 'Número errado', idea: 'Tenho uma ideia' },
    happened: { broken: 'O que aconteceu', number: 'Qual número está errado', idea: 'A ideia' },
    item: 'Último item copiado',
    noAnswer: '(não respondido)',
    about: 'O app e o computador',
    version: 'Versão do app',
    system: 'Sistema',
    memory: (total, free, app) =>
      `Memória: ${total} GB, ${free} GB livres, ${app} GB usados pelo app`,
    screen: 'Tela aberta',
    screens: {
      build: 'Build',
      tree: 'Árvore',
      atlas: 'Atlas',
      leveling: 'Leveling',
      shop: 'O que melhorar',
      web: 'Navegador',
      documents: 'Documentos',
      builds: 'Minhas builds',
      playing: 'Jogando',
      settings: 'Ajustes',
      second: 'Segunda tela',
      setup: 'Primeiros passos',
      'did-not-open': 'O app não conseguiu abrir'
    },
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
    kinds: { broken: 'Something broke', number: 'Wrong number', idea: 'I have an idea' },
    happened: { broken: 'What happened', number: 'Which number is wrong', idea: 'The idea' },
    item: 'Last copied item',
    noAnswer: '(not answered)',
    about: 'The app and the computer',
    version: 'App version',
    system: 'System',
    memory: (total, free, app) => `Memory: ${total} GB, ${free} GB free, ${app} GB used by the app`,
    screen: 'Open screen',
    screens: {
      build: 'Build',
      tree: 'Tree',
      atlas: 'Atlas',
      leveling: 'Leveling',
      shop: 'What to improve',
      web: 'Browser',
      documents: 'Documents',
      builds: 'My builds',
      playing: 'Playing',
      settings: 'Settings',
      second: 'Second screen',
      setup: 'First steps',
      'did-not-open': 'The app could not open'
    },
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
