import { ptParts } from './pt-parts'

/** The conversation that brings a build. The words are the app's own, with an AI or without one. */
export const ptBring = {
  ...ptParts,
  bringTalk: 'Conversa sobre a sua build',
  bringAsk: 'Qual build você quer jogar? Cole o link do guia.',
  bringAskNamed: '{name}, qual build você quer jogar? Cole o link do guia.',
  bringField: 'Cole o link do guia',
  bringFieldLevel: 'Escreva o nível',
  bringFieldOther: 'Cole outro link, se quiser',
  bringHaveFile: 'Já tenho o arquivo',
  bringNotYet: 'Ainda não escolhi',
  bringLater:
    'Sem pressa. Sites como o Maxroll e o Mobalytics têm guias de build. Quando escolher um, cole o link na conversa. Até lá, dá para conhecer o app com um personagem de exemplo.',
  bringExampleOn: 'Pronto, o personagem de exemplo está no app.',
  bringHere: 'Abri o guia do {site} aqui no app.',
  bringOffline:
    'O guia do {site} não abriu, porque o computador está sem internet. Quando ela voltar, é só tentar de novo.',
  bringOutside: 'Abri o guia do {site} no seu navegador.',
  bringMaxroll:
    'No quadro de peças ou de gemas, aperte o ícone do canto de cima, à direita. No planejador que abrir, aperte o botão de exportar para o jogo (“Export Build Planner” ou um nome parecido).',
  bringMobalytics:
    'Procure na página o botão de exportar para o planejador do jogo (“Build Planner Export” ou um nome parecido) e baixe o arquivo da build.',
  bringDrag: 'Depois, arraste os arquivos baixados para esta janela. Pode ser todos de uma vez.',
  bringTrouble: 'Não funcionou? Abrir no meu navegador',
  bringNoButton: 'Não achei o botão',
  bringNoButtonEnd:
    'A página salva também não traz a build. Se o guia tiver um código do Path of Building, cole aqui. Se não, cole o link de outro guia.',
  bringVideo:
    'De um vídeo eu não consigo pegar a build. Olhe a descrição dele: quem fez costuma deixar ali o link do guia. Copie esse link e cole aqui.',
  bringCutShort:
    'O arquivo não chegou inteiro. Confira sua internet e aperte de novo o botão do guia.',
  bringWithoutButton: 'Acontece: nem todo guia tem. Dá para trazer pela página salva:',
  bringOtherSite: 'Deste site eu não consigo pegar a build sozinho. O caminho mais curto:',
  bringOtherSite1: 'Abra a página no seu navegador e aperte Ctrl+S para salvar.',
  bringOtherSite2: 'Arraste o arquivo salvo para esta janela.',
  bringOtherSiteLink:
    'Se a página mostrar um código do Path of Building ou um link do pobb.in, cole aqui: é mais rápido.',
  bringOpenPage: 'Abrir a página',
  bringChoosePage: 'Escolher o arquivo salvo',
  bringPageNone:
    'Li a página salva e não achei a build nela. Procure no guia um botão de exportar, ou um link do pobb.in para colar aqui.',
  bringPageMany: 'Achei {n} builds nesta página. Qual você quer jogar?',
  bringPageUnnamed: 'Build {n} da página',
  bringPageLarge:
    'Esse arquivo é grande demais para ser uma página de guia. Veja se é o arquivo certo.',
  bringKeep: 'Ficar com a minha',
  bringPoint: '1 ponto',
  bringPoints: '{n} pontos',
  bringArrived: 'Sua build chegou:',
  bringFactPoints: '{n} pontos na árvore',
  bringFactPoint: '1 ponto na árvore',
  bringFactGem: '1 gema de habilidade',
  bringFactItem: '1 peça',
  bringFactGems: '{n} gemas de habilidade',
  bringFactItems: '{n} peças',
  bringFactPhases: '{n} etapas, conforme você sobe de nível',
  bringNoPoints: 'O arquivo não trouxe pontos da árvore.',
  bringNoGems: 'O arquivo não trouxe gemas.',
  bringNoItems: 'As peças comuns não vêm no arquivo. Tudo bem: dá para trazer as suas depois.',
  bringLevel: 'Em que nível está seu personagem hoje?',
  bringNotStarted: 'Ainda não comecei',
  bringLevelOdd: 'Escreva só o número do nível, de 1 a 100.',
  bringNext: 'Tudo certo. Agora é jogar, e o app vai mostrando o próximo passo.',
  bringNextFollows:
    'O app já está acompanhando o jogo: seu nível e seus pontos se atualizam sozinhos.',
  bringNextCopy:
    'Achou uma peça? Passe o mouse nela no jogo e aperte Ctrl+C: o app diz se vale trocar.',
  bringPresent: 'Me apresente a build',
  bringPresentNote: 'Usa uma mensagem da sua IA.',
  bringSee: 'Ver a build',
  bringReopen: 'Reabrir o guia',
  bringOther: 'Trocar de versão',
  bringOdd:
    'Não achei um link aí. Abra o guia no navegador, copie o endereço no alto da janela e cole aqui.',
  bringOddAsk: 'Quer perguntar algo? Guarde para a conversa com a IA, logo depois desta parte.',
  bringBack: 'Voltar para a conversa',
  bringKept: 'Vindas de guias',
  bringKeptRow: 'Versões guardadas',
  bringKeptText: 'Builds que você exportou num site. Aperte uma para usar.',
  bringQuestion:
    'Acabei de trazer esta build. Me apresente em poucas linhas: como ela joga, o que fazer primeiro e o que eu ainda preciso decidir.',
  bringQuestionLevel: 'Estou no nível {n}.',
  bringQuestionStart: 'Ainda não comecei o personagem.'
}
