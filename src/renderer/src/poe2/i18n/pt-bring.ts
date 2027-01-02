import { ptParts } from './pt-parts'

/** The screen that brings a build. The words are the app's own, with an AI or without one. */
export const ptBring = {
  bringBegun: 'Você já começou a importar uma build',
  bringArrived: 'Sua build chegou',
  bringTalk: 'Importar uma build',
  bringChoose: 'Escolher',
  bringDropPageText: 'É o arquivo que o Ctrl+S salvou.',
  bringDropPage: 'Solte a página salva aqui',
  bringDropAll: 'Pode soltar todos de uma vez.',
  bringDropFiles: 'Ou solte os arquivos .build aqui',
  bringTake: 'Importar',
  bringBeside: 'Abrir ao lado',
  ...ptParts,
  bringField: 'Cole um link ou código da build',
  bringFieldLevel: 'Escreva o nível',
  bringNotYet: 'Ainda não escolhi',
  bringLater:
    'Sem pressa. Sites como o Maxroll e o Mobalytics têm guias de build. Quando escolher um, cole o link no campo aqui de cima. Até lá, dá para conhecer o app com um personagem de exemplo.',
  bringExampleOn: 'Pronto, o personagem de exemplo está no app.',
  bringHere: 'Abri o guia do {site} aqui no app.',
  bringOffline:
    'O guia do {site} não abriu, porque o computador está sem internet. Quando ela voltar, é só tentar de novo.',
  bringOutside: 'Abri o guia do {site} no seu navegador.',
  bringMaxroll:
    'Na lateral da página, aperte “Build File Export” (ou um nome parecido) e baixe o arquivo de cada fase.',
  bringMobalytics:
    'Procure na página o botão de exportar para o planejador do jogo (“Build Planner Export” ou um nome parecido) e baixe o arquivo da build.',
  bringDrag: 'Depois, arraste os arquivos baixados para esta janela. Pode ser todos de uma vez.',
  bringNoButton: 'Não achei o botão',
  bringNoButtonEnd:
    'A página salva também não traz a build. Se o guia tiver um código do Path of Building, cole aqui. Se não, cole o link de outro guia.',
  bringVideo:
    'De um vídeo eu não consigo pegar a build. Olhe a descrição dele: quem fez costuma deixar ali o link do guia. Copie esse link e cole aqui.',
  bringCutShort:
    'O arquivo não chegou inteiro. Confira sua internet e aperte de novo o botão do guia.',
  bringWithoutButton: 'Acontece: nem todo guia tem. Dá para importar pela página salva:',
  bringOtherSite: 'Deste site eu não consigo pegar a build sozinho. O caminho mais curto:',
  bringOtherSite1: 'Abra a página no seu navegador e aperte Ctrl+S para salvar.',
  bringOtherSite2: 'Arraste o arquivo salvo para esta janela.',
  bringOtherSiteLink:
    'Se a página mostrar um código do Path of Building ou um link do pobb.in, cole aqui: é mais rápido.',
  bringOpenPage: 'Abrir a página',
  bringPageNone:
    'Li a página salva e não achei a build nela. Procure no guia um botão de exportar, ou um link do pobb.in para colar aqui.',
  bringPageMany: 'Achei {n} builds nesta página. Qual você quer jogar?',
  bringPageOne:
    'Achei 1 build nesta página, num link do {site}. Aperte para eu buscar na internet.',
  bringPagesFirst: 'Das páginas salvas, só a primeira contou: {name}.',
  bringPageUnnamed: 'Build {n} da página',
  bringPageLarge:
    'Esse arquivo é grande demais para ser uma página de guia. Veja se é o arquivo certo.',
  bringKeep: 'Ficar com a minha',
  bringPoint: '1 ponto',
  bringPoints: '{n} pontos',
  bringFactPoints: '{n} pontos na árvore',
  bringFactPoint: '1 ponto na árvore',
  bringFactGem: '1 gema de habilidade',
  bringFactItem: '1 peça',
  bringFactGems: '{n} gemas de habilidade',
  bringFactItems: '{n} peças',
  bringFactPhases: '{n} fases, conforme você sobe de nível',
  bringNoPoints: 'O arquivo não trouxe pontos da árvore.',
  bringNoGems: 'O arquivo não trouxe gemas.',
  bringNoItems:
    'As peças comuns não vêm no arquivo. Tudo bem: dá para copiar as suas do jogo depois.',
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
  bringPageNoList: 'A página salva não tem fases. Os arquivos já bastam.',
  bringPageNoPhases:
    'Esta página não tem fases: a build é uma só. Baixe o arquivo dela no guia e solte aqui.',
  bringPageCut:
    'A página salva não veio inteira, então não sei dizer se falta alguma fase. Salve de novo com Ctrl+S, com a página toda aberta. Os arquivos que você baixou no guia funcionam do mesmo jeito.',
  bringPageUnread:
    'Não consegui ler as fases desta página, então não sei dizer se falta alguma. Os arquivos que você baixou no guia funcionam do mesmo jeito.',
  bringOdd:
    'Não achei um link aí. Abra o guia no navegador, copie o endereço no alto da janela e cole aqui.',
  bringOddAsk: 'Quer perguntar algo? Guarde para a conversa com a IA, logo depois desta parte.',
  bringKept: 'Vindas de guias',
  bringKeptRow: 'Versões guardadas',
  bringKeptText: 'Builds que você exportou num site. Aperte uma para usar.',
  bringQuestion:
    'Acabei de importar esta build. Me apresente em poucas linhas: como ela joga, o que fazer primeiro e o que eu ainda preciso decidir.',
  bringQuestionLevel: 'Estou no nível {n}.',
  bringQuestionStart: 'Ainda não comecei o personagem.'
}
