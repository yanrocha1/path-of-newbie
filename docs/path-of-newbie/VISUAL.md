# Visual aprovado

Moderno, com um toque do jogo: superfície escura e lisa, título grande em serifa, muito respiro, brasa em pouca coisa e a arte pintada da classe dando o clima.

As regras de aparência estão em [REGRAS.md](REGRAS.md). As fotos usam builds e pessoas inventadas.

## O que é igual em todas as telas

- **Começo**: rótulo pequeno em brasa, título grande em Lora (`--poe2-title-size`) e, quando ajuda, uma linha de texto. Subtítulos em Lora itálica; o resto em Inter.
- **Arte da classe** (`art/ClassArt.tsx`): inteira, no canto de cima à direita. Com pouco espaço ela recua atrás das palavras; na Jogando e na Leveling do notebook ela fica menor (`--poe2-art-narrow`, uma medida só para as 37), para o rosto não ficar atrás de palavra nem de botão. Nenhum texto passa por cima do rosto, e o que passar pela pintura precisa de contraste de pelo menos 4,5. As 37 pinturas (`assets/classes`) têm a mesma composição: metade esquerda escura, rosto e arma à direita.
- **Símbolo da classe** (`ClassSymbol`, `assets/class-symbols`): para lugares pequenos, na cor do texto ao lado. O nome da classe vai sempre escrito junto.
- **Uma borda só** (`styles/poe2-edges.css`): linha de 1 px (`--poe2-line`; `--poe2-frame` no que se aperta ou escreve) e o canto cortado do botão principal (`--poe2-corner`). Caixa nova entra nessa lista; não invente raio, sombra ou cor de linha.
- **Moldura não imita material**: nada de pedra, viga, metal, rebite, tecido, losango de enfeite ou borda dupla. O desenho gravado atrás do equipamento é fundo, não moldura.
- **Símbolos** de um traço fino, em `shell/icon-shapes.ts` e `shell/ItemIcon.tsx`.
- **Foco do teclado**: contorno claro (`--poe2-focus`) que segue o canto cortado. Todo botão e campo precisa mostrar o seu.
- **Número desconhecido** aparece como "não informado", nunca como zero. Se a conta inteira da build falhou, uma frase e "Tentar de novo" ficam no lugar dos cinco números.
- Cores e medidas em `src/renderer/src/poe2/styles`. Reaproveite antes de criar.
- Marca em `src/renderer/src/poe2/assets/brand`. A Brasa é o mascote de espera e de conversa vazia.
- Toda tela funciona em 1440 × 900, 1920 × 1080 e 390 px, e com o Windows em 125% e 150%.
- No notebook (1093 × 615) nada fica coberto, cortado ou espremido: o que não cabe rola. Numa janela baixa, a conversa nova mostra as sugestões no lugar dos rostos.

## Calma

- Uma coisa grande por área; o resto fica quieto. Antes de acrescentar, tire.
- Sem título para o que já se entende olhando, e sem borda dentro de borda.
- Aviso é uma linha. A lista abre com um clique, e o app lembra se ela ficou aberta.
- **A conversa vem primeiro na coluna dela.** O que o app diz em cima das mensagens (item copiado, perguntas, versão nova) fica em até um terço do espaço; com mensagens na tela, vira uma linha. O resto abre com um clique por cima das mensagens, sem mover nenhuma. A conta está só em `shell/use-room-to-read.ts`, e `tests/poe2-room/room-to-read.spec.ts` mede a altura numa janela de verdade.

## Respiro

Uma escala só, em `styles/poe2-theme.css`. Use estes nomes no lugar de números soltos.

| Nome             | Medida | Onde                                                                   |
| ---------------- | ------ | ---------------------------------------------------------------------- |
| `--poe2-space-1` | 8 px   | Entre o símbolo e a palavra; o mínimo entre duas coisas que se apertam |
| `--poe2-space-2` | 12 px  | Entre botões vizinhos                                                  |
| `--poe2-space-3` | 16 px  | Dentro de um cartão e entre dois cartões                               |
| `--poe2-space-4` | 24 px  | Entre grupos da mesma seção e dentro de uma janela que abre            |
| `--poe2-space-5` | 32 px  | Entre seções                                                           |

- **O mínimo**: 8 px entre dois botões, links ou campos; 8 px do texto até a borda da sua caixa; 16 px entre dois blocos.
- **Um botão principal por área** (`.primary`). Os outros são `.secondary` ou `.action`, e o que só adia, fecha ou troca é `.quiet`: palavra sublinhada, sem caixa. Respostas de igual valor (qual personagem, qual anel) ficam todas em `.secondary`.
- **Não coube**: tire da vista o que é secundário e deixe a um clique. Nunca aperte nem diminua a letra.
- **Junto de propósito**: opções unidas numa moldura (`.choices`), menos, ajustar e mais do mapa (`.tools`) e os números em cima dos pontos da árvore (`.pl-map`). A lista com os motivos fica em `tests/poe2-room/kept-together.ts`; só entra ali o que é um controle só ou um desenho.
- **O teste** abre cada página de prova em 1093 × 614, 1440 × 900 e 1920 × 1080 e falha com o par, a distância e o tamanho da janela: `node node_modules/@playwright/test/cli.js test --config tests/poe2-room/playwright.config.ts --trace off`. Com `POE2_ROOM_REPORT=<pasta>` ele só lista, sem falhar; com `POE2_ROOM_PHOTOS=<pasta>` guarda as fotos. Tela ou estado novo precisa de página de prova, senão ninguém mede.

## Faixa das telas

Jogando, Leveling, Build, Árvore e Compras; o app abre na Jogando. Quando a campanha termina, o Atlas entra no lugar da Leveling e guarda dentro dele o começo do endgame e a campanha. Navegador, Documentos e Minhas builds são três símbolos pequenos no fim da faixa, com o nome na dica e no leitor de tela; um ponto no Documentos diz que a IA terminou um. Símbolo e nome sempre à vista, na mesma superfície do topo da conversa (`shell/band`). A tela aberta é um bloco liso em brasa com o canto do botão. O tom (`--poe2-open`) é mais fundo que o do botão principal, e o nome é claro (`--poe2-open-ink`), para o bloco não parecer outro botão. Com pouco espaço, o símbolo fica sobre o nome; no celular, a faixa desce para o pé.

## Leveling

- O próximo passo é o título, com o botão de marcar. Embaixo vêm a estrada do ato, as gemas em uso e a linha dos atos.
- Na estrada, o feito é pequeno e só diz o nome na dica, o próximo é o maior, e o que falta tem nome e nível embaixo.
- A estrada anda com a mão, com a roda e com o teclado. Sozinha ela só vai ao próximo passo, e nunca enquanto a pessoa olha outro lugar: aí aparece "Voltar para o agora".
- Os nomes na estrada são curtos (`leveling/short-names.ts`); o nome inteiro fica sob o título ou na dica.
- Sob o passo há uma observação de até duas linhas, a mesma na Jogando e na segunda tela (`leveling/StepNote.tsx`). Com spoilers, a área e o chefe. Sem spoilers, uma pista sem nome nenhum e "Mostrar onde", que abre só aquele passo.
- Na Jogando, o passo entra no título quando não há ponto para gastar, e o "1" da árvore fica só no contorno; numa build com conjuntos de arma, esse contorno tem a cor do conjunto ou a brasa, nunca cinza. O cadeado ao lado do ato mostra o estado e abre a chave em Ajustes.
- Ao lado dos spoilers há dois jeitos de ver o mesmo plano: **Caminho**, a estrada, que abre na primeira vez, e **Lista**. O app lembra (`levelingView`). Onde o título é comprido e falta espaço, ficam só os símbolos, com o nome na dica.
- **A Lista** (`leveling/CampaignList.tsx`) tem três alturas e mais nenhuma: ato em serifa grande, grupo em itálico com símbolo (Gemas, Peças, Campanha, Árvore) e linha. Só a linha de agora tem fundo e botão com palavra. Sem caixa em volta de linha, grupo ou ato.
- A Lista abre no passo de agora e depois só anda quando a pessoa pede. "Voltar para o agora" fica na linha do alto, para não cobrir nada. Ato concluído é uma linha que abre; o que ficou para trás continua embaixo dela.
- Sem spoilers, a Lista não tem "Mostrar onde" nem repete o lugar aberto na estrada.

## Painel de peças

O mesmo na Build, na Jogando e na segunda tela: quadros finos de canto cortado, com a raridade na cor da linha, fundo escuro próprio e luz quente atrás da peça. Entre os quadros aparece a pedra com o círculo gravado, que se apaga nas margens. O lugar vazio mostra a silhueta (`shell/PieceFigure.tsx`).

O desenho é nosso: `assets/forge/engraving.svg`, gravado por `generate-gear-backdrop.py` em `backdrop.webp`.

Um lugar que a build só descreve em texto não é vazio (`build/written-piece.ts`): mostra o desenho do tipo de peça, em tom de objetivo, com o nome curto que o texto der ou **Ver o que procurar**. Em foco, as linhas do autor. A foto só aparece quando o texto nomeia a base sem dúvida, ou é a do frasco que o nível da fase permite. Vazio é só o lugar de que a build não fala nada.

### O que você usa e o objetivo da build

As duas leituras nunca dividem um quadro sem dizer. `useOwnItems` traz só as peças que a pessoa copiou; `useGoalItems`, só as que a build pede na fase. Quem precisa das duas mostra as duas, cada uma com o nome. A conta de dados é `shared/poe2/live/own-and-goal.ts`.

- **Conjunto 1 e 2** aparecem só quando a build ou a pessoa tem segundo conjunto, nas cores da árvore. Só as mãos mudam. Os números são com as armas do conjunto mostrado; quando nenhuma habilidade funciona com elas, o título diz **com as armas do Conjunto 1**.
- A marca das duas setas diz que a peça da pessoa ainda não é a que a build pede. Só existe onde a build diz a peça e a pessoa já copiou a dela. Único vale pelo nome; as outras, pelo que dão. Anel serve em qualquer mão.
- **O objetivo é frio, o que a pessoa usa é quente.** No objetivo, o fundo do quadro, a linha em volta, o título e o nome dos números usam `--poe2-goal*`. Essa cor não serve para mais nada.
- Na **Jogando**, o quadro é o da pessoa, com um botão para o objetivo; a volta fica no mesmo lugar e do mesmo tamanho. Os números embaixo são sempre de quem é o quadro. Sem nada copiado, é o objetivo, com esse nome.
- Na **Build**, um quadro grande com o seletor **Você usa** e **Objetivo**. A peça em foco mostra os dois lados.
- Os números dizem de quem são e são calculados com as armas do conjunto mostrado. Trocar de dono ou de conjunto não é ganho nem perda: `NumberChange` recebe os dois no `of`. Ao recalcular, os últimos ficam, com um ponto e "atualizando". Depois de 45 segundos a tela para de esperar, e a resposta que chegar tarde ainda vale.
- **A segunda arma** (`shared/poe2/live/second-weapons.ts`): se a build pede aquele tipo só no Conjunto 2, o app põe a arma lá e avisa, com **Desfazer**. Arma e escudo, ou arco e aljava, vão juntos, com um **Desfazer** só. Vale também no sentido contrário, quando a build passa a pedir no Conjunto 1. Na dúvida pergunta uma vez, com um clique. O que a pessoa desfez ou recusou não volta.

|                       | 1093                                                    | 1440                                                    | 1920                                              |
| --------------------- | ------------------------------------------------------- | ------------------------------------------------------- | ------------------------------------------------- |
| Build, você usa       | ![](visual/itens-novo/build-voce-usa-1093.webp)         | ![](visual/itens-novo/build-voce-usa-1440.webp)         | ![](visual/itens-novo/build-voce-usa-1920.webp)   |
| Build, objetivo       | ![](visual/itens-novo/build-objetivo-1093.webp)         | ![](visual/itens-novo/build-objetivo-1440.webp)         | ![](visual/itens-novo/build-objetivo-1920.webp)   |
| Build, peça em foco   | ![](visual/itens-novo/build-foco-1093.webp)             | ![](visual/itens-novo/build-foco-1440.webp)             |                                                   |
| Jogando, você usa     | ![](visual/itens-novo/jogando-voce-usa-1093.webp)       | ![](visual/itens-novo/jogando-voce-usa-1440.webp)       | ![](visual/itens-novo/jogando-voce-usa-1920.webp) |
| Jogando, objetivo     | ![](visual/itens-novo/jogando-objetivo-1093.webp)       | ![](visual/itens-novo/jogando-objetivo-1440.webp)       | ![](visual/itens-novo/jogando-objetivo-1920.webp) |
| Jogando, conjunto 2   |                                                         | ![](visual/itens-novo/jogando-conjunto-2-1440.webp)     |                                                   |
| Jogando, nada copiado |                                                         | ![](visual/itens-novo/jogando-nada-copiado-1440.webp)   |                                                   |
| Texto do autor        | ![](visual/itens-novo/build-autor-1093.webp)            | ![](visual/itens-novo/build-autor-1440.webp)            | ![](visual/itens-novo/build-autor-1920.webp)      |
| Texto do autor, foco  | ![](visual/itens-novo/build-autor-foco-1093.webp)       | ![](visual/itens-novo/build-autor-foco-1440.webp)       |                                                   |
| Jogando, texto        |                                                         | ![](visual/itens-novo/jogando-autor-1440.webp)          |                                                   |
| Várias fases de peças | ![](visual/itens-novo/build-fases-1093.webp)            | ![](visual/itens-novo/build-fases-1440.webp)            |                                                   |
| O par de armas        |                                                         | ![](visual/itens-novo/par-de-armas-1440.webp)           |                                                   |
| A segunda arma        |                                                         | ![](visual/itens-novo/segunda-arma-1440.webp)           |                                                   |
| Pontos e peças        | ![](visual/itens-novo/jogando-pontos-e-pecas-1093.webp) | ![](visual/itens-novo/jogando-pontos-e-pecas-1440.webp) |                                                   |
| Armas do outro        |                                                         | ![](visual/itens-novo/build-armas-do-outro-1440.webp)   |                                                   |
| Em inglês             |                                                         | ![](visual/itens-novo/build-ingles-1440.webp)           |                                                   |

## Build

De cima para baixo: rótulo e nome, as fases em cartões baixos, os cinco números com símbolo colorido, uma linha com o que falta, e o painel de peças, que é a coisa grande da tela. As resistências são uma linha sob as peças. Tudo isso cabe em 1440 × 900.

- As fases aparecem uma vez só.
- **Ver mais** abre os outros números, só os que o motor sabe.
- A lista do que falta abre e fecha, e o app lembra.
- Aberta, ela mostra **E agora**: três passos numerados, cada um com o motivo em poucas palavras. O resto fica em **Ver tudo**, que começa sempre fechado.
- A ordem foi decidida pelo Aguiar, e quem ordena é o motor: primeiro o que não funciona (falta atributo ou Spirit), depois resistência abaixo do limite e lugares vazios, depois o que o arquivo pode não contar, e por fim os conselhos.
- Clicar em um passo leva à peça, à gema, ao número ou ao ponto da árvore, e o acende. Nada muda na build.
- Não há miniatura da árvore: a aba ao lado é dela.
- As gemas vão por prioridade, com número pequeno, e o motivo em até cinco palavras. Em cima, **Suba primeiro** e **Próximo suporte**, com a gema bruta que cada um pede. É sugestão do app, e a tela diz isso: é a segunda exceção pedida à regra de não dar conselho na direita. Quem ordena é uma função só (`shared/poe2/gem-order`), que a IA também recebe.
- O número do suporte é o botão de marcar que já foi colocado. Marcar é opcional, e nada cobra. A lista nunca troca de lugar na frente da pessoa.
- A ficha da gema diz a gema bruta de que ela precisa e, apagada, a família. Sem dado no jogo, não diz nada.

![Build](visual/040/final/build-1440.webp)
![As gemas em ordem](visual/062/gemas/onze-skills-1440.webp)
![Os três passos](visual/042/ultimos-valores/agora-1440.webp)
![Ver tudo](visual/042/ultimos-valores/agora-tudo-1440.webp)
![O passo que leva à gema](visual/042/ultimos-valores/agora-gema-1440.webp)
![O passo que leva ao ponto](visual/042/ultimos-valores/agora-ponto-1440.webp)
![Dica de um aviso](visual/040/final/dica-aviso-1440.webp)
![Dica do mouse](visual/040/final/dica-do-mouse-1440.webp)

- **Levar para o jogo** é um link ao lado do nível. Gravado, vira **Em dia no jogo**, e **Atualizar no jogo** quando a build mudou depois. A janela diz o que vai e o que continua só no app, com os botões sempre à vista na janela pequena. O botão grava na pasta do jogo; **Outra pasta** é a segunda opção.
- A oferta de ver a build dentro do jogo é um aviso como os outros, no fim da fila, só em Jogando, Build e Árvore. Aparece uma vez por build, e **Não, obrigado** vale para sempre. Depois de gravar, o mesmo lugar diz em dois passos o que fazer no jogo.
- O arquivo que acompanha a build não avisa quando grava. Só há aviso quando alguém mexeu nele: escolher o que fazer, ou deixar como está.

![A oferta](visual/no-jogo/oferta-1440.webp)
![O que fazer no jogo](visual/no-jogo/pronto-1440.webp)
![Levar para o jogo](visual/no-jogo/janela-1440.webp)
![O arquivo foi mudado](visual/no-jogo/mudado-1440.webp)
![A chave nos Ajustes](visual/no-jogo/ajustes-1440.webp)

- Uma dica só (`game-tip`), que abre com mouse, teclado e toque.
- As gemas usam a imagem do jogo; sem ela, a do mesmo suporte em outro nível; sem nenhuma, o nosso símbolo na cor da gema. A lista do que vem no app está em [GEMAS-SEM-ARTE.md](GEMAS-SEM-ARTE.md).
- O que não vem no app é buscado quando aparece na tela: primeiro o nosso símbolo, depois a imagem, no mesmo lugar e tamanho. A lista está em [IMAGENS-DO-JOGO.md](IMAGENS-DO-JOGO.md).
- O que o autor da build escreveu aparece na dica da gema, da peça ou do ponto, com um sinal discreto no lugar. Nunca em lista grande.
- O que o arquivo não traz é dito uma vez só, no lugar vazio, com o próximo passo.

## Árvore e Atlas

![Árvore](visual/040/final/arvore-1440.webp)
![Atlas](visual/040/final/atlas-1440.webp)

A árvore usa a arte do jogo (`art/game-art`). A legenda e os botões ficam numa faixa no pé do mapa, fora do desenho.

**A ordem da ascensão** é um detalhe, e nunca um destaque: um número pequeno ao lado da moldura de cada ponto da build, sem fundo nem bolinha, para não parecer o próximo ponto da árvore. Só o próximo a pegar fica em brasa, e o que já foi pego vira um visto apagado. Com o mapa longe, o número que não cabe ao lado se afasta com uma linha fina. Onde a build não diz a ordem, não há número. A ordem mora só em `src/shared/poe2/live/ascendancy-order.ts`, e a IA lê a mesma.

**Pontos principais** são só etiquetas com os nomes, separadas por tipo, sempre na mesma ordem: Keystones, Dano, Defesa, Mana e recursos, Velocidade, Minions, Controle, Habilidades e Outros. Só aparece o tipo que a build tem.

- No topo, o número grande; na mesma linha, em duas linhas discretas, atributos, joias e quantos pontos são novos.
- Cada tipo tem um símbolo, um nome curto e uma cor, no símbolo, no traço da etiqueta e na luz da árvore. Os três moram em `tree/point-kinds.ts`. A cor nunca vem sozinha.
- Nenhuma descrição na coluna: o que o ponto faz está na dica, que abre dentro da coluna para não tapar o ponto aceso na árvore.
- Clicar na etiqueta leva a árvore até o ponto. O nome do tipo acende todos os pontos dele e escurece o resto; clicar de novo desfaz.
- O pontinho de brasa marca o que é novo, só quando os novos são a menor parte.
- `tree/fit-labels.ts` reparte a altura: uma linha por grupo e as que sobrarem a partir do primeiro. O resto fica no **+N**, que abre ali mesmo. Com 130 pontos cabe sem rolar em 1440 × 900.
- No notebook a coluna fica sob a árvore, em duas colunas, com até três linhas por grupo.

A regra dos grupos mora só em `tree/point-group.ts`, e o teste ao lado guarda a tabela de todos os pontos.

![Pontos principais](visual/042/lateral-da-arvore/nivel-95-1440-pt.webp)
![Um tipo aceso](visual/042/lateral-da-arvore/tipo-aceso-1440-pt.webp)
![Pontos principais no nível 12](visual/042/lateral-da-arvore/nivel-12-1440-pt.webp)

**Meu personagem** segue o mesmo jeito. No topo, o número grande dos pontos usados, com "Corrigir" e a ascendência em duas linhas discretas. O próximo ponto é a única coisa grande. Os números ficam em duas colunas curtas, com os nomes curtos da aba Jogando. O que eles contam está na dica. Destino é uma frase, com o resto menor embaixo.

![Meu personagem](visual/042/junta-4/arvore-ao-vivo-1440x900.webp)

## Compras e Navegador

Em Compras, a coisa grande é a peça para comprar agora, com três botões: abrir o item, Comprei e Já vendeu. Em cima, o que sobra do dinheiro e uma linha por resistência com tem, falta e folga, sempre em %; sem nada gasto, só o que você tem; com pouco espaço, essas linhas vão para baixo da peça, para os botões caberem sem rolar. As outras peças são uma linha cada. Substitutas aparecem só como número. Sem lista, há uma frase e um botão que começa a conversa. Nada na aba é de exemplo.

![Compras](visual/050/compras/lista-1440.webp)
![Navegador](visual/040/final/navegador-1440.webp)

## Documentos

As páginas que a IA monta ([plano](PAGINAS.md)). A IA só escreve texto; as peças são nossas (`poe2/documents`), e o arquivo baixado usa as mesmas peças e a mesma folha, `poe2-document.css`, que por isso só depende das cores do tema. Excluir não pergunta antes: o aviso com Desfazer fica no pé da tela, sem cobrir a lista. Os exemplos da lista vazia e o Continuar mandam a mensagem no clique; Pedir mudança só cita o documento no campo, porque falta a pessoa dizer o quê.

## Jogando, segunda tela e janelinha

O próximo ponto é o título. Ao lado, um anel com os pontos gastos e quanto falta para a próxima fase. A árvore não tem moldura e se apaga nas margens; as peças e os números ficam na coluna da direita ou, com a tela em pé, embaixo.
À vista fica só o que falta para a fase. Clicar num ponto da árvore marca como pego, e clicar de novo desmarca; quando muda mais de um, uma frase curta diz quantos e traz Desfazer. O número para digitar, os pontos fora do caminho e o aviso de árvore antiga aparecem ao clicar no número; a dica dele também os diz, e o painel da skill repete os avisos. Quando o app está estimando, o anel diz "estimado" no lugar de "pontos". O texto ao lado diz de que são: "Faltam 18 pontos para a próxima fase". O tempo no nível fica em duas linhas curtas, e uma palavra do título nunca quebra no meio (`tests/poe2-room/next-point.spec.ts`).

A pessoa anda pela árvore com liberdade: arrastar, roda do mouse e pinça (sempre zoom, no ponto do cursor), dois dedos para o lado, setas, `+`, `-` e `0`. Os controles ficam no canto, sem caixa; o de voltar só aparece quando ela saiu do próximo ponto e chama de leve se ele mudou. Clicar no título também leva até ele. O mapa é o mesmo da aba Árvore (`tree/use-map-hand.ts`, `tree/use-map-wheel.ts`).

**Conjuntos de arma na fila.** Em qualquer zoom, o círculo do número tem borda grossa e número na cor do conjunto (1 vermelho, 2 verde), sobre um fundo escuro da mesma cor; o ponto comum é brasa. Círculo cheio é só a etiqueta do conjunto, que fica pequena no pé do número e some quando a do desenho já aparece. Números que se cobririam se afastam, com uma linha até o ponto. A legenda fica ao lado dos botões do mapa. Na aba Árvore, o próximo ponto de um conjunto tem o anel da cor e, por fora, o de brasa. Nada disso existe numa build sem conjuntos.

**Pontos por conjunto.** A legenda diz quantos pontos cada conjunto tem do total ("24 de 24 pontos"), só com a etiqueta e sem o nome, que é do seletor das peças ao lado, e, tocada, recebe o número que o jogo mostra. Abaixo de 900 px de área sai a palavra pontos. Enquanto o app só supõe que um conjunto está sem lugar, a linha pede para conferir o número no jogo e não fala em devolver. Com mais pontos do que o jogo permite, ele diz que perdeu a conta, mostra "?" e pede o número dos dois conjuntos, sem ordem nenhuma. Com o número da pessoa, ou com o registro provando que os dois estão cheios, ela diz quantos devolver e quantos deles voltam depois; "Ver quais" troca a árvore para os pontos a devolver: número em quadrado claro com um sinal de menos, nunca o círculo dos que faltam pôr, e os dois nunca aparecem juntos. O que o app só supõe é dito como suposição. Fotos em `visual/pontos-por-conjunto`.

Quando o jogo mostra um nível novo, um bloco pequeno no canto da árvore diz o que a build pede a partir dele: o próximo ponto, as gemas e os suportes que entram (a skill principal primeiro) e a fase que começou. No máximo três linhas; o resto espera em "e mais N". Fica até a pessoa clicar em Feito, e o que não foi feito soma com o próximo nível. Se nada muda, não aparece. Nunca vai para a janelinha.

O bloco nunca cobre o próximo ponto: o mapa se centra no maior pedaço que sobra ao lado ou embaixo dele (`playing/uncovered.ts`). Num mapa pequeno, o bloco mostra só os desenhos e os nomes, e "Detalhes" abre o resto.

![Num notebook pequeno](visual/042/junta-4/jogando-nivel-1093x614.webp)

Embaixo do próximo ponto, uma linha apagada diz a coisa mais próxima que a build vai pedir e a pessoa ainda não tem: "No nível 31 você vai precisar de 62 de Inteligência, tem 48". É uma por vez e some quando está resolvida. O clique abre "Onde conseguir" por cima da árvore, com no máximo quatro lugares calculados pelo motor. Se parte do número é da build, a linha diz.

![O que a build vai pedir](visual/043/junta/jogando-o-que-vem-1440x900.webp)
![Onde conseguir](visual/043/junta/jogando-onde-conseguir-1093x614.webp)

O Spirit aparece como "pedido / tem", nunca como sobra negativa. Quando não cabe, o número fica vermelho e uma frase embaixo diz o que desligar ou quanto conseguir. Se o app não sabe as recompensas da campanha, a frase diz quanto as skills pedem, quanto o app contou e para ver no jogo, e não manda desligar nada. Ela é a única que fala de Spirit: a linha em cima dos números deixa de citar.

![Spirit que não cabe](visual/043/preparar/jogando-spirit-nao-cabe-1440x900.webp)

Depois que o personagem morre, uma linha calma embaixo do próximo ponto oferece ajuda, por até meia hora. O clique mostra, por cima da árvore, no máximo dois pontos fracos e um botão que escreve a pergunta na conversa, sem enviar. Sem vermelho, contador ou som, e várias mortes seguidas são um convite só. O tempo no nível e desde quando a pessoa joga hoje ficam apagados ao lado do anel; o que o app não sabe não aparece. Nada disso vai para a segunda tela nem para cima do jogo.

![Depois de morrer](visual/043/junta/jogando-ajuda-aberta-1440x900.webp)

Só um aviso por vez em Jogando, nesta ordem: ajuda depois de morrer, subir de nível, o que vem depois. Os outros esperam a vez. O que a pessoa abre fica até ela fechar, e nada cobre o próximo ponto (`playing/PlayingPanel.tsx`).

Em janela pequena, Jogando nunca rola sozinha e o próximo ponto fica à vista. Item copiado e novidade de nível (com a fase) dividem um lugar só, no alto da coluna: o mais recente aberto, o outro numa linha que abre com um clique (`playing/PlayingHappened.tsx`).

A ascendência e o aviso da vez são uma linha cada, de ponta a ponta embaixo do ponto e do anel. No notebook, com uma delas à vista, o anel encolhe, o tempo de jogo espera e a pintura recua, para o título caber numa linha e a árvore aparecer (`tests/poe2-room/close-quarters.spec.ts`).

O dano por segundo é a última linha dos números, e só aparece quando há um número de verdade.

Sem o acompanhamento do jogo, o rótulo diz também a fase, e o convite para ligar é um link sob a conta. Sem build, a aba é o começo: trazer a build.

![Jogando](visual/090/junta/ranking-em-jogando-1440.webp)
![O que mudou no nível](visual/042/subir-de-nivel/jogando-um-nivel-1440x900.webp)
![Segunda tela](visual/040/final/segunda-tela-1440.webp)
![Segunda tela com a conversa](visual/040/final/segunda-tela-com-conversa-1440.webp)
![Segunda tela em pé](visual/040/final/segunda-tela-em-pe-1080.webp)
![Janelinha](visual/042/peca-em-uso/janelinha-sem-campo-420.webp)
![Janelinha com o item copiado](visual/042/peca-em-uso/janelinha-item-420.webp)

A janelinha só mostra: a conversa é no app e, se a pessoa quiser, na segunda tela.

### Resposta por cima do jogo

Ao copiar um item com o jogo na frente, um cartão aparece ao lado do cursor. Ele some sozinho, ou quando o cursor se afasta do item. O valor vem logo abaixo do nome, do mesmo tamanho da resposta; são as duas únicas coisas grandes. Depois vêm até três motivos e o lugar da peça. O cartão não tem botão nem movimento, e as palavras são as mesmas do cartão no app (`glance/OverView.tsx`).

O lugar do valor já nasce com a altura final, com "vendo no site de trocas", e completa sem mover o resto.

![Item com valor](visual/042/peca-em-uso/cartao-valor-escuro-1440.webp)
![Nada guardado ali](visual/042/peca-em-uso/cartao-novo-escuro-1440.webp)

### A peça em uso

O item copiado só é comparado com o que a pessoa disse que usa, por personagem. Sem peça guardada ali, o cartão diz isso, mostra o que o item dá e chama a peça da build de destino. Nunca diz "não melhora" nem "pode largar" por causa dela.

Trocar de tipo de arma também entra na conta, com o antes e depois: uma arma de duas mãos é comparada com as duas mãos de hoje, e o que não pode ficar ao lado da nova sai junto. O cartão diz tudo o que sai. "Não serve para a sua build" só aparece quando a skill pede outra arma ou o escudo. Quando sobra uma mão vazia, o cartão avisa que com algo nela pode melhorar, e nunca diz "Pode largar" por essa conta. Se uma das peças que sairiam é da build, e não uma que a pessoa disse usar, não há comparação: o cartão diz qual mão ele não sabe. Quem usa uma arma de duas mãos e copia escudo, foco ou aljava não vê conta: o cartão diz que a arma ocupa as duas mãos e mostra o destino da build. Se o item vai junto com outra arma, como a aljava com o arco, a resposta é que não dá para comparar. O app não inventa o par.

Ctrl+C duas vezes no mesmo item, em até dois segundos e com o jogo na frente, guarda a peça. O cartão diz o lugar e o que saiu; o Desfazer fica no app. Uma linha ensina o gesto até ele ser usado. Em anéis, charms e mãos, ao lado do Desfazer há "Era o Anel 2": troca o lugar na hora, e volta ao outro o que estava lá. A peça fica com o personagem em jogo, ou com a build escolhida à mão enquanto o jogo não disse quem é. Com os lugares iguais cheios, sai a peça confirmada há mais tempo, nunca a que a pessoa acabou de confirmar; copiar duas vezes uma peça já guardada também confirma. Sem nenhuma confirmada nos últimos dez minutos, sai a do lugar comparado. Uma arma nova troca a do primeiro conjunto, menos quando essa acabou de ser confirmada e as duas cabem nas mãos; só vai para o segundo quando a build usa ali uma arma daquele tipo e o lugar está vazio.

![Guardado](visual/042/peca-em-uso/cartao-trocou-1440.webp)

Na aba Jogando, com a conversa ao lado, a resposta fica embaixo do equipamento e se lê sem rolar em 1440 × 900 (`copied-item/CopiedBrief.tsx`): veredito, valor, de quem é o lugar, até quatro números em duas colunas e os botões. O que piora e não coube é contado em vermelho. Enquanto ela está aberta, saem os números de baixo e os frascos, e as peças não encolhem. "Ver tudo" abre o cartão inteiro por cima e diz quantos avisos ele tem. A conversa guarda só uma linha: o nome, o veredito e Perguntar.

![Uma resposta só](visual/044/telas/jogando-item-1440x900.webp)
![Com tudo o que pode ter](visual/044/telas/jogando-item-cheio-1440x900.webp)
![No notebook](visual/044/telas/jogando-aviso-1093x614.webp)

### Comparar os itens copiados

Embaixo do item copiado, em Jogando, "Comparar os 10 copiados" abre a lista por cima da aba. O link fica mesmo depois de fechar o cartão. A lista mora ali porque é onde a pessoa está ao voltar do mapa; Últimos valores, em Compras, é só de preço, guarda dez e atravessa os dias.

- **Uma coisa grande:** o primeiro, com foto, uma frase do que ele faz, o lugar, a peça que sai, o valor já calculado e "Estou usando". Os outros são uma linha cada, quatro à vista, e abrem com um clique.
- **Só o que se sabe.** Sem saber o que a pessoa usa naquele lugar, o item vai para "Fora da ordem", sem número e com o motivo. Se nenhum melhora, a tela diz isso e nenhum fica grande.
- **Por lugar do corpo** só com a lista toda aberta, com oito ou mais em ordem e algum lugar disputado. O número é sempre o da ordem geral.
- **Só da sessão.** Fica na memória e some ao fechar o app. Cada personagem vê os itens que copiou com ele; trocar de build refaz a ordem dos mesmos itens. Nunca busca no site de trocas.
- **Uma conta por vez,** só com a lista aberta ou quando a IA pergunta. O que já foi medido para aquela build não se mede de novo.
- **A frase diz o que mudou de verdade.** Item que tira resistência diz "menos resistência a fogo", nunca "menos vida". Se resolve um atributo e deixa outro faltando, diz os dois.
- **O que não se veste fica fora:** tem o cartão dele, não entra na lista nem na conta do link.
- **Uma chave desliga a lista toda:** está ligada desde a 0.9.0. É `COPIED_LIST_ON`, em `src/shared/poe2/copied-item/copied-list-on.ts`.

![Dez itens](visual/090/junta/ranking-dez-1440.webp)

### Serve para outra build

Depois da resposta, e só quando ela não é "Vale usar", o cartão pode ganhar uma linha: "Guarde para a sua Lich: +12% de dano". "Pode largar" e "Vale vender" viram "Guarde"; as outras respostas ficam. O lugar da linha já nasce com o cartão, então nada se mexe. Sem peças ou pontos daquele personagem, a linha termina em "sobre a build pronta", e essa parte nunca é cortada. Se o cartão já sumiu, ela fica só em "Últimos valores". No cartão curto ela fica junto do veredito, sem rolar. A frase que termina em dois-pontos ("Outras builds procuram isto:") vem sempre colada na lista que anuncia.

![Guarde](visual/044/outra-build/por-cima-do-jogo-serve-1440.webp)
![Guarde, em Jogando](visual/044/telas/jogando-item-outra-build-1440x900.webp)

## Item copiado enquanto a conta não chega

A resposta costuma chegar antes de dar para ler outra coisa. Passando de 0,4 s, o cartão diz com qual peça está comparando e o que o item dá, lido do próprio item. Nunca um veredito nem um número da pessoa antes da conta. A resposta entra no lugar.

## Item copiado que não se veste

Tablet, waystone, moeda, runa, gema e o que o app não conhece têm resposta na hora, mesmo sem build e sem saber quem joga. O título é o que ele é ("Tábua de mapa"). Embaixo vem uma linha do próprio texto do item; onde o texto não diz, uma frase do app (`copied-item/about-words.ts`). O tipo vem da classe que o jogo escreve (`src/shared/poe2/copied-item/item-types.ts`).

- Nunca compara com a build, nem diz que melhora ou piora.
- "Vale vender" e "Vale pouco" só com valor. Sem valor: "Ainda não sei quanto vale."
- As três moedas de troca nunca são "Vale vender". Item de missão só diz o que é, sem valor.
- Gema diz se está na build e em qual habilidade.
- Waystone, moeda, runa e o resto que empilha mostram a foto do jogo, no lugar e no tamanho do desenho. Sem foto, fica o desenho; tablet é sempre desenho.
- Sem spoilers, nome de chefe ou lugar da história some do nome, da linha e da pergunta para a IA. Em português esses nomes não são todos conhecidos, então o texto de um item de missão some inteiro.

O cartão por cima do jogo tem o mesmo tamanho e lugar.

## Valor do item copiado

O cartão no app, o cartão por cima do jogo e a aba Jogando dizem o valor com as mesmas palavras, num só componente (`prices/ValueLines.tsx`).

A foto e o veredito aparecem na hora; o valor chega depois, sem mexer no resto. É preço pedido em parecidos, nunca de venda. Junto dele vem a confiança: boa, média ou baixa, e só a baixa chama a atenção. No app, a linha de baixo diz o motivo, em até cinco palavras, e a hora em que foi visto. Por cima do jogo fica só a confiança, na mesma linha de antes. A regra está em [REGRAS.md](REGRAS.md). Nenhum número tem mais de dois algarismos que contam. Na pausa entre duas buscas, a linha diz que está esperando.

O valor aparece em uma moeda, em destaque, e nas outras duas embaixo, pequenas e numa linha só (`prices/CoinLine.tsx`). A principal é Divine a partir de 1 Divine; abaixo disso, Chaos ou Exalted, a que mais anúncios usam, sem ficar abaixo de 1 quando a outra não fica. Uma faixa cuja ponta barata ficaria abaixo de 0,1 desce para a moeda seguinte. Sem anúncios, a maior em que o valor é 1 ou mais. A regra está só em `src/shared/poe2/prices/coins.ts`. Onde as faixas não cabem, as moedas pequenas viram um número só. Moeda sem cotação não aparece.

![As três moedas](visual/061/moedas/caro-depois-1440.webp)

Um único é buscado do mesmo jeito, pelo nome, pela base e só pelos números que variam nele. Até a resposta chegar, ou sem ela, aparece a **média do nome**, dita assim. Único sem número que varia fica com a média. Nunca há uma segunda busca sozinha: com poucos, o cartão diz e oferece Conferir melhor.

![Único com valor próprio](visual/042/ultimos-valores/unico-valor-1440.webp)
![Único enquanto busca](visual/042/ultimos-valores/unico-buscando-1440.webp)

![Faixa de valor](visual/042/valor-dos-itens/faixa-1440.webp)
![Faixa de valor por cima do jogo](visual/090/valor/jogo-faixa.webp)
![O site recusou](visual/042/valor-dos-itens/recusado-1093.webp)
![Empilhável](visual/042/valor-dos-itens/pilha-1093.webp)
![Em Ajustes](visual/042/valor-dos-itens/ajustes-1440.webp)

Em "Vale vender", uma linha discreta diz por quanto anunciar: rápido e com calma, em números redondos e na mesma moeda, a principal ou, se arredondar mudar mais de um décimo, a menor. Sem outra busca e sem prometer que vende. Quando a frase inteira não cabe, sai o "Para anunciar" e ficam os dois números: o rápido sozinho pareceria ser o valor (`prices/OneLine.tsx`). Com confiança baixa a linha não existe.

**Conferir melhor** fica só no cartão dentro do app, embaixo do motivo. Depois do clique o lugar dele diz só o resultado ("A confiança subiu."), nunca como a busca foi feita, sem mexer no resto.

![Confiança boa por cima do jogo](visual/061/valor/sobre-o-jogo-boa-1440.webp)
![Antes de Conferir melhor](visual/061/valor/no-app-antes-1440.webp)
![Depois de Conferir melhor](visual/061/valor/no-app-depois-1440.webp)

![Para anunciar](visual/044/outra-build/anunciar-1440.webp)

### Últimos valores

Em cima, na aba Compras: os dez últimos itens que tiveram valor, guardados só neste PC. Aparecem três; "Ver todos" abre o resto, com as outras ligas embaixo, cada uma com o nome dela.

- Clicar abre a resposta que o item teve, com há quanto tempo. Nada é buscado sozinho; "Buscar outra vez" some em item de outra liga e, com a busca desligada, dá lugar ao botão que liga ali mesmo.
- Se a nova busca não der certo, o valor antigo e a data dele ficam.
- Com o relógio do PC mudado, a idade vira "sem data certa". A ordem é a das cópias.
- Em Jogando, "Últimos valores" embaixo do item copiado leva à lista.

![Lista](visual/042/ultimos-valores/valores-lista-1440.webp)
![Resposta guardada](visual/042/ultimos-valores/valores-resposta-1093.webp)
![Ligação em Jogando](visual/042/ultimos-valores/jogando-ligacao-1440.webp)

## Conversa

![Conversa nova](visual/040/final/conversa-nova-1440.webp)
![Conversa em andamento](visual/090/previsao/suggested-1440.webp)
![Histórico](visual/040/final/historico-1440.webp)
![Cartão de troca](visual/040/final/cartao-de-troca-800.webp)
![Plano em passos](visual/040/final/plano-em-passos-480.webp)
![Avisos e entrada na conta](visual/040/final/avisos-e-entrada-na-conta-602.webp)

### Conversa solta (0.5)

- **Escrever enquanto a IA responde.** O Parar fica sempre no canto direito; o Enviar só aparece ao lado quando há algo escrito. O que espera fica numa caixa em cima do campo, com uma lixeira em cada mensagem. Numa janela baixa a caixa vira uma linha.
- **Duas conversas.** O histórico diz “Respondendo”, “Pronta” ou “Precisa de você” antes da data. Fora dele, só um ponto no botão do histórico. A terceira espera uma terminar, e o app diz por quê.
- **Achar.** Uma lupa no topo, só com conversa aberta, e Ctrl+F.
- **Três sugestões**, uma linha cada: o que acabou de acontecer, depois a build, depois as de sempre. Só enchem o campo.
- **Caderno e Meus pedidos** são uma página de Ajustes. O botão dos pedidos só existe para quem tem algum. A página tem, nesta ordem, Seus personagens, O que a IA aprendeu sobre você e Meus pedidos. Quando a IA anota, a conversa não mostra nada: a linha aparece no Caderno com a marca "nova" até ser vista. A página não conta linhas nem palavras, e não explica como funciona por dentro.

### Arquivos na mensagem

- Qualquer arquivo entra por colar, soltar ou pelo botão de mais, e vira uma ficha em cima do texto: nome, tipo e o x. Imagem é miniatura; build mostra o nome, a classe e o nível.
- As fichas ocupam até três linhas e depois rolam. O texto e os botões nunca saem da vista.
- O que a IA não consegue ler é dito antes de enviar, em uma frase apagada. O que ficou de fora é dito em vermelho, com o motivo.
- Só arquivos de build, sem texto, abrem a conversa de trazer build. Com texto, vão para a IA.

### Trocar de build pela conversa

- Um cartão com o nome da build, a que está em uso, a que passa a ser, e **um botão só**: Usar esta build. Quem não quer, não clica.
- Trocada na hora, em Acesso total, não há cartão: fica a linha de [mudança na hora](#o-que-a-ia-pode-fazer).
- Trocada pelo cartão, o mesmo cartão diz o que mudou e o botão vira Voltar para a anterior.
- A conversa continua aberta e passa a ser a da build nova. Ninguém copia resumo.

### O que a IA pode fazer

- O escudo fica ao lado do botão de anexar, com o ícone da permissão. O nome aparece quando sobra lugar. Acesso total é amarelo.
- O pedido ocupa o lugar da caixa de mensagem: o que a IA quer em cima, o arquivo ou comando inteiro no meio, Negar e Permitir embaixo. Em janela baixa o meio rola e os botões ficam. Em cima do comando vai uma frase com o que ele faz e onde, lida do próprio comando e nunca das palavras da IA (`shared/poe2/command-does.ts`). Na menor dúvida, a frase é "Não sei dizer o que este comando faz". O comando cru fica inteiro, menor.
- O foco vai para o cartão, nunca para um botão: um Enter da mensagem não pode permitir nada.
- Depois da resposta fica só uma linha apagada na conversa.
- O que a IA muda na hora, porque a pessoa pediu, é uma linha só (`chat/ChangeLine.tsx`): ícone, o que mudou e Desfazer. Desfeita, ou mudada depois, a linha diz isso e o botão some. O documento tem o Desfazer no próprio cartão.
- O aviso de texto de fora é uma faixa discreta acima da caixa, com "Voltar a pedir" e "Entendi". Ele não muda a permissão sozinho.

### Trocar de build

O app guarda todas as builds da pessoa, até 20.

- Em cima do campo de escrever fica só o nome da build. Ele abre a lista: símbolo da classe, nome, classe, nível e quando foi usada. A atual fica marcada.
- Trocar muda tudo de uma vez: telas, números, segunda tela, Atlas e conversa. Cada build volta na fase em que ficou.
- Tirar uma build pergunta antes, na própria linha. As conversas e o Atlas dela ficam.
- A conversa de outra build oferece a troca no lugar do campo de escrever.
- Se o jogo mostra outra classe e há build para ela, o app oferece a troca uma vez. Nunca troca sozinho.
- O campo de escrever não diz se há spoilers: a escolha fica em Ajustes.

![Lista de builds](visual/042/trocar-de-build/lista-1440.webp)
![Conversa de outra build](visual/042/trocar-de-build/conversa-de-outra-1440.webp)

## Primeiro uso, build e Ajustes

Dá para pular a escolha da IA. A conversa então diz que só ela precisa de uma, com um botão para escolher; o lado direito inteiro funciona sem IA.

O primeiro uso termina em **Tudo pronto para jogar**: uma chave por coisa, tudo ligado, e a pessoa desliga o que não quiser.

- A lista mora só em `src/renderer/src/poe2/ready-to-play/things.ts`. O passo, a tela de quem atualiza, os Ajustes e os botões que ligam ali mesmo leem dela. No máximo seis linhas.
- Cada linha diz o que a pessoa ganha e o que é lido ou enviado. O resto fica em "Saber mais", com as palavras dos Ajustes.
- Nada muda antes do botão. Fechar no meio não liga nada.
- O acesso da IA fica embaixo, separado, com o padrão de hoje marcado. Nunca é escolhido pela pessoa.
- Quem atualiza vê a mesma tela uma vez, só com o que está desligado. O que a pessoa desligou de propósito aparece, mas fica fora de "Ativar tudo".
- Barrar a pessoa por algo desligado pede um botão que liga ali (`TurnOnHere`), nunca só o caminho até os Ajustes.

![Primeiro uso](visual/090/junta2/primeiro-uso-1093.png)
![Trazer build](visual/040/final/trazer-build-1440.webp)
![Sem build](visual/040/final/sem-build-1440.webp)
![Ajustes](visual/040/final/ajustes-1440.webp)
![Perfil](visual/040/final/perfil-1440.webp)
![Contas de IA](visual/090/antigravity/ajustes-1440.webp)

**Relatar um problema** é o besouro ao lado da engrenagem. Um campo só, com Falar e Pôr foto embaixo, e um botão grande. As escolhas de build e conversa começam desligadas. Um ponto no besouro diz que um relato não saiu.

![Relatar um problema](visual/090/junta/besourinho-com-foto-1440.webp)

## Versão nova

O aviso fica com a conversa e muda no mesmo lugar: saiu, baixando, pronto, esperando o jogo fechar, instalando e falhou. Cada passo pede um clique.

![Baixando](visual/042/atualizar/baixando-pt-1440.webp)

## Movimento

Dezoito lugares. Da amostra: rosto do agente, próximo ponto com o anel, ponto pego, O que falta e troca de aba. Depois: item copiado, peça nova, número que mudou, nova fase, troca, passo do plano, build trazida, primeiro uso e o jeito de cada rosto. Por último: Minhas builds, a lista de builds, o bloco de subir de nível e a peça aberta, que só chegam, uma vez, em cerca de 0,2 segundo (`motion/use-opens.ts`).

- Só `transform` e `opacity`, por `motion/motion.ts` e `styles/poe2-motion.css`. A tela já muda para o estado final; a peça desliza por cima, e o clique nunca espera.
- Um acontecimento por vez, por `playMoment`: o mais raro vence e nada espera na fila. Só os raros (nova fase, build trazida, primeiro uso) tomam a tela.
- A diferença de um número aparece por cima do nome ou do ícone. O número já é o certo e nada sai do lugar.
- Nada se repete para sempre: o rosto descansa depois de cerca de um minuto.
- Tudo para com a janela sem foco ou escondida, com menos movimento no sistema, e em Ajustes, Aparência, Animações leves.

### Ícones vivos

Sete símbolos ganham um gesto próprio: vida, escudo, mana, Spirit, dano, resistência que está ruim e peça única.

- O gesto lembra o que o símbolo é; não use o mesmo brilho em outro. Não acrescente um oitavo sem tirar um.
- A luz é uma camada pronta (`shell/LivingIcon.tsx`, `styles/poe2-symbols.css`) que aparece e some. O desenho do símbolo e o número não mudam.
- O símbolo é enfeite: onde algo é contado (número que mudou, peça que pousa, build trazida), ele se apaga e espera.
- `motion/symbol-turns.ts` decide a vez: ao abrir a tela, com o mouse em cima, e depois um por vez com pausa longa, até um minuto sem uso.

## O que procurar

- Clicar numa peça da Build abre, dentro do quadro dela, no máximo três atributos para procurar. O primeiro é o único grande; os outros são discretos.
- São números do Path of Building, nunca da IA. É a exceção pedida à regra de não dar conselho na direita, e só para peça aberta.
- A conta é feita na peça que a pessoa guardou, e a tela diz o nome dela. Sem peça guardada, é a da build, e a tela diz que não sabe qual a pessoa usa.
- A ordem: o que não funciona, resistência abaixo do limite, dano ou defesa e, por último, velocidade. Nada que piore outra coisa entra.
- O que não se sabe é dito em uma frase ("não informado"). Peça única e peça boa também ganham só uma frase.
- A peça aberta fica no quadro até clicar nela de novo ou em outra. A dica da peça fecha no clique, para não cobrir a resposta.
- Como o ganho foi calculado, e o que sai para dar lugar, fica na dica de cada linha.

## Filtro, últimos avisos e vendedores

- O filtro mora em Ajustes, Filtro de itens. Desligado, a página tem uma chave só; ligado, mostra por cima de qual filtro, o que destaca agora e como usar no jogo, em três passos.
- No jogo, o que a build procura usa a brasa do app: única da build no tom mais forte, com som; a base da build em seguida; peça parecida só com borda e fundo. O resto fica como o filtro da pessoa manda. Nada some sem um clique da pessoa, ou sem ela ligar Limpar sozinho. Nome, classe ou comando sem prova fica fora do arquivo (`filter-rules.ts`).
- Os avisos novos seguem a regra dos outros: um por vez, em uma linha, abertos por quem quiser. O de recarregar só vem quando muda a faixa de nível, a fase, a build ou o filtro de baixo; uma peça nova muda o arquivo em silêncio.
- A limpeza vai em seis degraus, um por personagem. A sugestão é uma só, a do momento, e espera a IA acabar de responder; "Agora não" vale até o degrau seguinte. Depois dela, "Está escondendo demais" fica no aviso por meia hora, e sempre na página. A página diz o degrau em palavras e o que some nele.
- Versão nova do NeverSink: uma frase e "Usar a nova", em Ajustes, Filtro, e uma vez em Jogando. "Agora não" cala o aviso de Jogando até a versão seguinte; em Ajustes ele fica. "Voltar para o de antes" mora na mesma linha. Trocada pela IA a pedido, vira a linha com Desfazer na conversa.
- Antes de "Esquecer", Ajustes mostra duas listas curtas, "Apaga" e "Fica". Quem muda o que `forgetMe` apaga muda as listas.
- Últimos avisos fica atrás do sino, com as ferramentas de Jogando, e em Ajustes, Avisos: no máximo doze, hora à direita, a linha inteira é o botão. O sino não conta nem pisca.
- O lembrete dos vendedores tem "Não lembrar mais" no próprio aviso e a mesma chave em Ajustes, Avisos.

## Minhas builds

- Um cartão por build, com a arte da classe dela. A que está nas telas é a única grande e ocupa a linha inteira; as outras ficam em colunas menores.
- O cartão inteiro é o botão que troca. Mudar o nome, ligar a um personagem e tirar são botões pequenos no pé, e a pergunta de cada um abre dentro do próprio cartão.
- "No jogo agora" é só um losango de brasa e três palavras: marca a build do personagem que está em jogo, que pode não ser a aberta.
- O que não se sabe é dito ("não informado", "nenhum ligado"). O nome do personagem nunca é lido: ele aparece como classe e nível.

Antes e depois: o botão só aparece no cartão da build cujo personagem já tem retrato. A tela compara Agora com o momento logo antes da última mudança, ou com outro da lista: no máximo seis números, só os conhecidos nos dois momentos, e a diferença ao lado. O dano só entra quando os dois são da mesma coisa (pessoa ou minions). Embaixo, uma linha diz o que é da pessoa e o que é da build. Com um retrato só, diz o que fazer para ter outro.

## Caminhos

- Um caminho é outra build dentro da build. O original é o do guia e nunca muda; não se apaga nem muda de nome.
- A oferta aparece só na conversa: o que muda, três ou quatro números em destaque (o pior deles sempre entra), quantos pioram e a tabela inteira a um clique. "Usar este caminho" é o único botão cheio. A janela Comparar caminhos segue a mesma ordem, com a tabela fechada.
- A tabela só aparece para quem pede números ou quando o assunto é trocar algo. Pergunta de orientação é respondida em texto, mesmo que a IA tenha feito a conta.
- A tabela só tem o que serve para aquela build: com Chaos Inoculation a vida não é ganho nem perda, quem não usa Energy Shield não vê a linha, e o dano diz se é da pessoa ou dos minions. O que fica igual vem recolhido. Ganho e perda têm cor e sinal.
- O que o motor não calcula é "não informado". Lados medidos com penalidades diferentes, ou com donos de dano diferentes, não ganham diferença.
- A marca do caminho em uso não tem moldura e fica ao lado do nível em Build, Árvore e Compras, e sob o anel de pontos em Jogando. Só existe quando a build tem mais de um caminho. O botão ao lado dela volta ao original com um clique.
- Em Minhas builds, "Caminhos" abre a lista dentro da própria tela, e apagar pergunta no próprio cartão.
- Enquanto a IA pede permissão, em janela baixa os avisos somem para dar lugar ao pedido.
