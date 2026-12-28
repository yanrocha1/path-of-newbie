import { ptPaths } from './pt-paths'
import { ptShots } from './pt-shots'
import { ptTalk } from './pt-talk'
/** The history of conversations, and whose each one is. */
export const ptChats = {
  ...ptShots,
  ...ptTalk,
  ...ptPaths,
  chats: 'Histórico',
  closeChat: 'Fechar a conversa',
  barConnectAi: 'Conectar uma IA',
  showChats: 'Ver o histórico de conversas',
  hideChats: 'Esconder o histórico',
  noChats: 'Suas conversas ficam guardadas aqui.',
  fromZero: 'Começar do zero',
  searchChats: 'Buscar nas conversas',
  searchingChats: 'Procurando…',
  noChatFound: 'Nenhuma conversa com isso.',
  backToCurrent: 'Voltar para a atual',
  goOnHere: 'Continuar por aqui',
  goOnWithSummary: 'Continuar com um resumo',
  chatShortened: 'A IA resumiu a conversa até aqui',
  chatReadEarlier: 'Você está relendo uma conversa antiga.',
  chatReadOther: 'Esta é a conversa de {build}. Para continuar nela, troque para essa build.',
  chatReadSpoilers:
    'Esta conversa já ouviu spoilers, e agora eles estão desligados. Dá para reler; para continuar nela, ligue os spoilers.',
  chatReadForgot:
    'Depois desta conversa, você pediu para esquecer o que escreveu sobre você ou voltou os ajustes ao padrão. Agora ela é só para reler.',
  chatClosedSpoilers:
    'Você desligou os spoilers, e a conversa anterior já tinha ouvido alguns. Por isso esta começa do zero; a outra está no histórico.',
  chatClosedForgot:
    'Você pediu para esquecer o que contou sobre você. Por isso esta começa do zero; a anterior está no histórico.',
  chatTwins:
    'Esta build parece uma que você já usou aqui. Se for a mesma, continue a conversa dela; se não, é só escrever.',
  goOnTwin: 'Continuar a conversa: {build}',
  buildOfChat: 'Build desta conversa: {build}. Trocar de build',
  switchToThat: 'Trocar para essa build',
  buildUsed: 'usada {when}',
  yourBuilds: 'Suas builds',
  noKeptBuilds: 'Suas builds ficam guardadas aqui.',
  bringOneMore: 'Trazer outra build',
  switchFailed: 'Não consegui abrir essa build. Tente de novo.',
  removeKept: 'Tirar build',
  removeKeptAsk: 'Tirar esta build do app? As conversas e o Atlas dela continuam guardados.',
  removeKeptFailed: 'Não consegui tirar a build. Tente de novo.',
  myBuilds: 'Minhas builds',
  buildsOpen: 'Ver minhas builds',
  buildsFile: 'arquivo {name}',
  buildsOpenThis: 'Abrir a build {build}',
  buildsPlaying: 'No jogo agora',
  buildsPoints: 'Pontos pegos',
  buildsFrom: 'Veio de',
  buildsUsed: 'Usada',
  buildsCharacter: 'Personagem do jogo',
  buildsNoCharacter: 'nenhum ligado',
  buildsLink: 'Ligar a um personagem',
  buildsLinkWhich: 'Qual personagem joga com esta build?',
  buildsNobodySeen:
    'Nenhum personagem visto ainda. Ligue o acompanhamento do jogo e pegue um ponto.',
  buildsUnlink: 'Desligar de {character}',
  buildsIAmOn: 'Estou jogando com esta',
  buildsRename: 'Mudar o nome',
  buildsName: 'Nome da build',
  buildsSave: 'Guardar',
  buildsNotDone: 'Não consegui guardar. Tente de novo.',
  switchOffer: 'Você tem uma build para esse personagem: {build}.',
  switchYes: 'Trocar de build',
  switchNo: 'Agora não'
}
