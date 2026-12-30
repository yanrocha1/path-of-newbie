/** Read by the window, by main and, with no build step, by the script of `relatos/`. */
export const REPORT_SCREEN_NAMES = {
  build: { pt: 'Build', en: 'Build' },
  tree: { pt: 'Árvore', en: 'Tree' },
  atlas: { pt: 'Atlas', en: 'Atlas' },
  shop: { pt: 'O que melhorar', en: 'What to improve' },
  web: { pt: 'Navegador', en: 'Browser' },
  documents: { pt: 'Documentos', en: 'Documents' },
  builds: { pt: 'Minhas builds', en: 'My builds' },
  settings: { pt: 'Ajustes', en: 'Settings' },
  second: { pt: 'Segunda tela', en: 'Second screen' },
  playing: { pt: 'Jogando', en: 'Playing' },
  leveling: { pt: 'Leveling', en: 'Leveling' },
  setup: { pt: 'Primeiros passos', en: 'First steps' },
  'did-not-open': { pt: 'O app não conseguiu abrir', en: 'The app could not open' }
} as const

export const REPORT_KIND_NAMES = {
  broken: { pt: 'Algo quebrou', en: 'Something broke' },
  number: { pt: 'Número errado', en: 'Wrong number' },
  idea: { pt: 'Tenho uma ideia', en: 'I have an idea' }
} as const
