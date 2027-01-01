import { ptAccess } from './pt-access'

/** What the AI may read on this PC. */
export const ptGameFiles = {
  ...ptAccess,
  setFolders: 'Pastas e permissões',
  setFoldersAbout: 'O que a IA pode fazer neste PC. Só você muda isto.',
  gameFilesFolders: 'Pastas liberadas',
  gameFilesNone: 'Nenhuma pasta escolhida. A IA pergunta antes de ler.',
  gameFilesNever: 'Bom saber',
  gameFilesNeverLabel: 'Quem recebe o que foi lido',
  gameFilesTitle: 'Pastas que a IA lê sem perguntar',
  gameFilesHint: 'Vale para ler. Para mudar algo, conta a permissão da conversa.',
  gameFilesSentTo: 'O que for lido vai para a empresa da IA que você escolheu.',
  gameFilesLasts:
    'Vale para todas as conversas e IAs, mesmo depois de reabrir o app, até você desligar em Ajustes, Pastas e permissões.',
  gameFilesLastsHere:
    'Vale para todas as conversas e IAs, mesmo depois de reabrir o app. Para desligar, escolha “Nenhuma”.',
  gameFilesOff: 'Nenhuma',
  gameFilesOffHint: 'Só vale a permissão de cada conversa.',
  gameFilesGame: 'Só as pastas do jogo',
  gameFilesGameHint: 'Filtros, builds, idioma e filtro em uso. Nunca o login nem as conversas.',
  gameFilesNotFound: 'Não achei a pasta do Path of Exile 2 neste PC.',
  gameFilesChosen: 'Escolher pastas',
  gameFilesChosenHint: 'A IA lê sem perguntar o que estiver nas pastas que você escolher.',
  gameFilesAdd: 'Escolher pasta…',
  gameFilesRemove: 'Remover {folder}',
  gameFilesFailed: 'Não deu para guardar a escolha. A IA vai perguntar antes de ler.',
  gameFilesTooWide: 'Essa pasta é grande demais. Escolha uma pasta menor dentro dela.',
  gameFilesSystem: 'Essa pasta é do Windows ou de programas. Escolha outra.',
  gameFilesPrivate: 'Essa pasta pode guardar logins. Escolha outra.',
  gameFilesNetwork: 'Essa pasta fica em outro computador. Escolha uma deste PC.',
  gameFilesMissing: 'Não consegui abrir essa pasta. Escolha outra.',
  gameFilesTooMany: 'Você já escolheu 8 pastas. Remova uma antes.',
  gameFilesAsk: 'A IA quer ler as pastas do jogo neste PC sem perguntar a cada arquivo.',
  gameFilesAllow: 'Permitir só as pastas do jogo',
  gameFilesNotNow: 'Agora não',
  gameFilesGoOn: 'Pronto, você já pode ler os arquivos do jogo.',
  gameFilesRead: 'Leu: {files}',
  gameFilesListed: 'Viu a lista de arquivos do jogo'
}
