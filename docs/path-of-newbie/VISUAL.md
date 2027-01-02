# Visual

**A imagem manda.** Preto quente, letra creme e uma brasa só, no próximo passo. A pintura, a árvore e as peças são a parte grande da tela; o resto é quieto e quase sem caixa.

Este guia basta para montar uma tela. As outras regras do projeto estão em [REGRAS.md](REGRAS.md); as fotos do desenho escolhido, em [visual/novo](visual/novo/LEIA.md). De **Faixa das telas** para baixo está o que cada tela faz. Quando a aparência de uma tela discordar desta primeira parte, vale esta parte. As telas inteiras de hoje estão em `visual/inteiro` e `visual/telas`; foto de pasta numerada (`visual/040` a `visual/090`) mostra o que a peça diz, não a cor nem a letra de hoje.

## Onde está cada coisa

| O quê                                                        | Onde                                                       |
| ------------------------------------------------------------ | ---------------------------------------------------------- |
| Cores, letras, espaços, cantos, sombras, camadas e movimento | `src/renderer/src/poe2/styles/poe2-theme.css`, e só lá     |
| As peças prontas                                             | `src/renderer/src/poe2/system`                             |
| Todas as peças em todos os estados                           | `system/catalogue/Catalogue.fixture.tsx`, nas fotos abaixo |
| Nomes que só as telas antigas usam                           | `styles/poe2-theme-today.css`; não use em nada novo        |
| O que ainda está fora do sistema                             | `system/debt.json`                                         |
| A ordem das folhas de estilo                                 | `styles/every-look.css`: base, sistema, telas              |

Nenhum componente traz a própria folha: ela entra na lista de `styles/every-look.css` (e na de `every-look-glance.css`, se a segunda janela, a janela flutuante ou o cartão sobre o jogo a usam). Entre duas regras do mesmo peso vale a do arquivo que vem por último, e antes essa ordem era a da montagem: o app instalado saía diferente das páginas de prova. O teste `styles/every-look.test.ts` falha se alguém voltar a importar uma folha solta.

Para ver o catálogo: `node node_modules/vite/bin/vite.js --config tests/poe2-room/vite.config.mts` e, no endereço que ele mostrar, `/fixtures.html?theme=dark&id=poe2/system/catalogue/Catalogue:rules` (ou `press`, `numbers`, `build`, `pieces`, `people`, `whole`; com `English` no fim, em inglês).

![Regras](visual/sistema/regras.webp)
![Apertar](visual/sistema/apertar.webp)
![Números](visual/sistema/numeros.webp)
![O quadro da Build](visual/sistema/quadro.webp)
![O mesmo quadro em inglês](visual/sistema/quadro-ingles.webp)
![Peças](visual/sistema/pecas.webp)
![Bots, chat e Ajustes](visual/sistema/bots-e-chat.webp)
![Juntas](visual/sistema/juntas.webp)
![Uma tela inteira só com as peças](visual/sistema/tela.webp)
![A mesma tela no notebook](visual/sistema/tela-1093.webp)

## Montar uma tela

1. **Diga o próximo passo.** Ele é o `ScreenTitle`, com o fim em itálico (`ember`), e o único `Button kind="main"`.
2. **Escolha a coisa grande**: a pintura (`PicturePlace`), a árvore ou o quadro de peças (`Leather`). Uma só.
3. **Ponha o resto em `Block`**, um assunto em cada. O que só ajuda fica a um clique.
4. **Diga o que aparece** enquanto carrega, quando não há nada e quando falha: `Moment`.
5. **Faça a página de prova** (`*.fixture.tsx`) em português e em inglês, e veja em 1093 × 614, 1440 × 900 e 1920 × 1080. Sem ela, ninguém mede a tela.

```tsx
<ScreenTitle above={t('nextPoint')} title="Breath" ember="of Fire" overPicture>
  <Button kind="main" onClick={show}>{t('showInTree')}</Button>
</ScreenTitle>
<Block title={t('skills')}>
  <Rows label={t('skills')}>
    <ListRow picture={<GemStone … />} title="Contagion" onPress={open} />
  </Rows>
</Block>
```

## Qual peça usar

| Preciso de                      | Peça                                                                 | Não use para                                     |
| ------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------ |
| O próximo passo da tela         | `Button kind="main"`, uma vez                                        | Uma segunda ação, mesmo importante               |
| Qualquer outra ação             | `Button`                                                             |                                                  |
| Adiar, trocar, ver mais         | `Button kind="word"`                                                 | A ação que a pessoa veio fazer                   |
| Fechar, copiar, aumentar        | `IconButton`, sempre com `name`                                      | Ação que o símbolo sozinho não diz               |
| Ir de uma tela a outra          | `Tabs`                                                               | Escolher um valor                                |
| Uma entre poucas, todas à vista | `Choice` (`marksOnly` nos conjuntos)                                 | Mais de quatro                                   |
| Uma entre muitas                | `Pick`; a fase da build também                                       | Duas ou três                                     |
| Ligar e desligar                | `Switch`; nos Ajustes, `SettingRow`                                  | Uma ação que acontece na hora                    |
| Escrever uma linha              | `Field`, com o erro em `problem`                                     | A conversa, que é `WriteBox`                     |
| O título da tela                | `ScreenTitle` (`long` se o nome for comprido)                        | Título de bloco, que é o `title` do `Block`      |
| Um assunto                      | `Block`                                                              | Cada item de uma lista                           |
| Números do personagem           | `AmountStrip`; os da build, com `goal`                               |                                                  |
| O que mudou                     | `Change`; várias linhas, `CompareLines`                              | Número que não mudou                             |
| Quanto já foi feito             | `Progress`                                                           | Espera                                           |
| O conjunto de arma              | `SetMark`, nunca só a cor                                            |                                                  |
| O quadro das peças              | `Leather` com `PieceBoard`; na Build, `WornOrGoal`                   |                                                  |
| Uma peça só                     | `PieceFrame`, sempre dentro de um `Leather`                          |                                                  |
| As duas peças comparadas        | `SideBySide`, dentro de um `Leather`                                 | O quadro inteiro lado a lado: foi descartado     |
| O item copiado                  | `CopiedCard`                                                         |                                                  |
| Lista                           | `Rows` com `ListRow`                                                 |                                                  |
| As habilidades com os suportes  | `Skills`, `Skill` e `Gem`, com o `GemStone` de cada gema             |                                                  |
| Botões que se usam pouco        | `MoreMenu`, os três pontos                                           | O próximo passo da tela                          |
| As fases da build               | `Phases`                                                             |                                                  |
| Um ponto da árvore ou do Atlas  | `PointHead` e `PointOptions`                                         |                                                  |
| Uma novidade                    | `Notice`, uma linha e uma ação                                       | Explicação longa                                 |
| Carregando, vazio ou erro       | `Moment`                                                             | Um pedaço pequeno: use `waiting` da própria peça |
| A conversa                      | `ChatColumn`, `Bubble`, `WriteBox`                                   | Janela flutuante                                 |
| A barra da esquerda e os bots   | `LeftBar`, `BotButton`, `Bot`                                        |                                                  |
| Uma janela                      | `WindowFrame`, `SideMenu`, `SettingGroup`, dentro do `dialog` do app |                                                  |
| A logo                          | `shell/Brand`                                                        | Outro desenho dela                               |

Falta uma peça? Veja se uma tela vai usar mesmo. Se vai, ela entra em `system`, com todos os estados, e no catálogo.

**Estados.** Tudo que se aperta tem parado, mouse em cima, apertado, foco do teclado e desligado; e escolhido ou esperando quando fizer sentido. As peças já trazem os seus. Desligado continua legível e nunca é só transparência.

## Regras, com o certo e o errado

**Brasa cheia uma vez por tela, no próximo passo.** Em letra, só o fim do título.

- Certo: "Ver preço" em brasa e "Objetivo" num botão comum.
- Errado: dois botões em brasa, ou uma aba, um rótulo, uma linha ou um número em brasa.

**Escolhido é creme.**

- Certo: a aba aberta com a linha creme; o botão ligado com fundo creme e letra escura.
- Errado: o escolhido em brasa, ou só com outro tom de cinza.

**Quase nenhuma caixa.** Um `Block` por assunto, sem linha em volta. Dentro dele, uma linha fina ou espaço.

- Certo: três gemas numa lista, com uma linha entre elas.
- Errado: três cartões com borda dentro de um cartão.

**Título em Lora, o resto em Inter.** Itálico em brasa só no fim do título. Número é Inter.

- Certo: `font: var(--poe2-title-2)` com `letter-spacing: var(--poe2-title-tight)`.
- Errado: `font-size: 21px`, título todo em itálico, letra maiúscula espaçada.

**Ganho sobe em verde, perda desce em coral, sempre com a seta.** Use `Change`.

- Certo: ▲ 5.560.
- Errado: 5.560 só verde, ou verde para dizer "pronto" num botão.

**Conjunto 1 é o losango índigo; conjunto 2, o hexágono ouro velho; sempre com o número.** As cores mudam em duas linhas do tema.

- Certo: `<SetMark set={2} />` ao lado de "Conjunto 2". Em cima do creme ele ganha sozinho um contorno escuro.
- Errado: uma bolinha da cor, ou a cor do conjunto em outra coisa.

**A peça e a linha levam a dica do jogo e o destaque da IA.** Toda peça que o jogo conhece abre a dica com o mouse, o teclado e o toque; quando a IA ou um aviso fala dela, ela acende.
Sem dica (`useTipAnchor(null)`) ou sem número (`null`), a peça fica como se não tivesse nenhum.

- Certo: `<PieceFrame tip={useTipAnchor(item.tip)} lit={useHighlightNumber('item:helmet')} />`, e os mesmos dois no `ListRow`. O `onPress` continua valendo junto.
- Errado: converter uma tela e deixar a dica ou o número da conversa para trás.

**O couro é um desenho só, atrás do quadro inteiro.** A peça não tem fundo próprio: tem uma claridade e um fio.

- Certo: um `Leather` com o título, o seletor e as dez peças dentro.
- Errado: um couro, um quadrado liso ou um medalhão atrás de cada peça.

**O que a pessoa usa e o objetivo nunca se confundem.** O que ela usa tem couro, linha cheia, título reto e os números de hoje. O objetivo não tem couro: é escuro, com linha tracejada, título em itálico, os números da build e "hoje" embaixo.

- Certo: `WornOrGoal` com `AmountStrip goal` quando o objetivo está aberto.
- Errado: trocar só a palavra do título, ou os números de um com as peças do outro.

**Canto quase reto.** Cortado só no botão principal, no cartão do item copiado e na janela dos Ajustes.

- Certo: `border-radius: var(--poe2-corner)`.
- Errado: canto cortado em botão comum, campo ou bloco; pílula em botão.

**Letra sobre pintura precisa de escuro atrás**, com contraste de pelo menos 4,5. Nada passa por cima de rosto.

- Certo: `ScreenTitle overPicture`, com o botão de palavra dentro dele; `AmountStrip goal`, que já traz o escuro.
- Certo, com mapa: pintura, mapa e título nesta ordem, e o mapa com `z-index: var(--poe2-layer-picture)`. Sem isso o escuro do título fica embaixo do mapa.
- Errado: letra ou `Button kind="word"` direto na parte clara da pintura.

**Movimento curto e com motivo.** `--poe2-quick` na cor, `--poe2-slow` no que anda. Nada se repete sem parar, fora a espera. Com "reduzir movimento", no Windows ou no app, tudo fica parado no estado final; as peças já fazem isso.

- Certo: o bot se mexe uma vez com o mouse em cima, e enquanto responde.
- Errado: brilho girando atrás de um botão.

**Bot não tem nome nosso.** A pessoa dá o nome; o leitor de tela diz o que o desenho é.

## Tamanho

O tamanho do app mora numa linha só: `--poe2-unit`, em `styles/poe2-theme.css`. O `0.85` dela é a escolha do projeto: tudo cerca de 15% menor que nas fotos aprovadas, e o espaço que sobra vai para a árvore e a arte. Letra, espaço e peça saem todos dessa linha.

- Letra nunca fica abaixo de 12 px no tamanho normal.
- A pessoa aumenta e diminui o app todo com Ctrl +, Ctrl − e Ctrl 0, ou em Ajustes, Aparência: de 70 a 130%, e o app lembra (`settings/app-size.ts`). A roda do mouse na árvore muda só a árvore.
- Medida que depende da janela sai de `--poe2-unit`. Um corte por largura (`@container`) olha o lugar da peça, não a janela: a 130% a janela de 1440 px vale 1107.
- Confira a tela a 70, 100 e 130% nas três janelas.
- **Tamanho mínimo.** A janela do app não fica menor que 1093 × 614 de área útil, vezes o aumento do app (`src/shared/poe2/windows/least-size.ts`). Num monitor pequeno o mínimo cede: abaixo de 760 px de largura Jogando, Árvore e Atlas ficam em pé e rolam. A segunda janela para em 380 × 540 e a janela flutuante em 320 × 320. `tests/poe2-room/least-window.spec.ts` mede todas.
- **Texto sobre o mapa ou a pintura.** Um esmaecido só, sem borda, atrás da coluna de texto inteira. Nenhuma linha tem caixa própria.

**As fotos aprovadas** estão em [visual/novo](visual/novo/LEIA.md), e elas mandam: se uma peça do sistema impede de chegar nelas, mude a peça. `tests/poe2-room/beside-approved.mjs` põe cada tela ao lado da foto dela, e o resultado está em `visual/telas`.

## Medidas

**Cores**, pelo papel: `background`, `chat-background` e `surface` (fundos); `raised` e `raised-hover` (o que se aperta ou escreve); `text`, `muted` e `quiet` (três níveis de letra); `chosen` com letra `ink`; `accent`; `gain` e `loss`; `goal` (o que a build pede, em linha ou símbolo); `warning`; `set-1` e `set-2` com número `set-ink`; `leather`, `engraving` e `place`; `line` e `frame`. O menor contraste de letra é 4,8, no pior fundo.

**Letras**, sempre pelo `font` inteiro, que já traz a altura da linha. Elas crescem com a janela.

| Nome                   | Onde                                       |
| ---------------------- | ------------------------------------------ |
| `title-5`, `title-4`   | Título da tela; `title-4` no nome comprido |
| `title-3`              | Uma coisa dentro da tela: o ponto, o preço |
| `title-2`, `title-1`   | Bloco; parte de um bloco                   |
| `letter-5`, `letter-4` | O número da tela; os outros números        |
| `letter-3`             | Embaixo do título, e a conversa            |
| `letter-2`             | Texto e botão                              |
| `letter-1`             | Detalhe                                    |

**Espaços**, em 1440 × 900. Eles crescem com a janela, e cada um tem um mínimo:

| Nome      | Medida | Onde                                                                   |
| --------- | ------ | ---------------------------------------------------------------------- |
| `space-0` | 3 px   | Duas linhas da mesma coisa; nunca entre dois botões                    |
| `space-1` | 7 px   | Entre o símbolo e a palavra; o mínimo entre duas coisas que se apertam |
| `space-2` | 10 px  | Entre botões vizinhos                                                  |
| `space-3` | 14 px  | Dentro de um bloco e entre dois blocos                                 |
| `space-4` | 20 px  | Entre grupos da mesma seção e dentro de uma janela                     |
| `space-5` | 27 px  | Entre seções                                                           |

O que se aperta tem 37 px de altura em 1440 × 900 e nunca menos de 28 (`press`), no notebook. Não coube? Tire da vista o que é secundário e deixe a um clique; não aperte.

**Camadas**, de baixo para cima: `layer-picture`, `layer-over`, `layer-chat`, `layer-bar`, `layer-top`, `layer-window`, `layer-tip`. A pintura fica embaixo de tudo o que está no mesmo lugar que ela; por cima dela vem só o escuro do título.

## O que confere sozinho

- **A trava** (`system/keeps-to-the-system.test.ts`, na conferência do GitHub) só deixa passar os nomes do tema em cor, letra, espaço, canto e sombra; o resto falha, e ela diz o que usar no lugar. Vale no arquivo de estilo, no `style` da peça e nas classes do Tailwind. Um nome do próprio arquivo (`--largo`) vale o que foi posto nele. Tamanho e posição ficam livres. O que pode está em `system/allowed-values.ts`. Arquivo novo começa em zero. Os antigos estão em `system/debt.json` com a conta de cada um, que só diminui. Ao converter um arquivo, rode e envie a lista menor:
  `POE2_DIVIDA_BAIXAR=1 node node_modules/vitest/vitest.mjs run --config config/vitest.config.ts src/renderer/src/poe2/system`
- **O respiro** (`tests/poe2-room`) abre toda página de prova nos três tamanhos e falha com menos de 6,5 px entre dois botões, 6,5 px do texto à borda da caixa ou 12 px entre dois blocos, os menores espaços do tema: `node node_modules/@playwright/test/cli.js test --config tests/poe2-room/playwright.config.ts --trace off`. Com `POE2_ROOM_REPORT=<pasta>` só lista; com `POE2_ROOM_PHOTOS=<pasta>` guarda as fotos. O que fica junto de propósito está em `tests/poe2-room/kept-together.ts`, com o motivo.
- **Ajustes parado** (`tests/poe2-room/settings-still.spec.ts`): clica e anda com Tab em todas as seções, e a janela não pode rolar por dentro nem ficar mais alta que ela mesma.
- **O catálogo** (`tests/poe2-room/catalogue.spec.ts`) é conferido com o teclado, os nomes lidos em voz alta e o contraste, nas duas línguas.

## Fazer a página de prova de uma tela

Um arquivo `NomeDaTela.fixture.tsx` ao lado da tela, com dados inventados:

```tsx
import { defineFixture } from '../../component-fixtures/component-fixture'
import { ProofPage } from '../system/catalogue/ProofPage'

export const minhaTela = defineFixture({
  render: () => <ProofPage>…</ProofPage>
})
```

- `ProofPage` já traz os estilos do app e ocupa a janela inteira. Sem ela a página abre preta: a que mostra a prova tem a altura do conteúdo, e uma tela sem altura some.
- Um estilo que é só daquela tela entra pela própria tela.
- A tela que rola tem uma coluna com `min-height: 0` e `overflow-y: auto`, como a folha **Tela** do catálogo, que junta título, pintura, números, quadro e frascos.
- Dica do jogo na prova? Ponha `<GameTipLayer />` dentro da página.
- Para ver: `node node_modules/vite/bin/vite.js build --config tests/poe2-room/vite.config.mts`, depois `preview` com o mesmo `--config`, e abra `http://127.0.0.1:5198/fixtures.html?theme=dark&id=poe2/pasta/NomeDaTela:minhaTela`.

## Bonequinhos, logo e pinturas

- **Bonequinho** (`system/Bot.tsx`): fica parado. Com o mouse ou o foco do teclado no botão, toca os seis quadros uma vez, em 850 ms, e para. Enquanto responde, repete com pausa. Um novo é um `webp` em `assets/bots`, com os seis quadros de 256 px lado a lado, o primeiro parado, e a frase que o leitor de tela diz.
- **Logo** (`shell/Brand.tsx`): o mascote atrás do mapa, em `assets/brand/mascote.webp`, com o nome escrito em texto. Toda tela usa este componente. Com o mouse em cima ele levanta os olhos e pisca, uma vez, em 920 ms. O ícone do Windows é `resources/poe2/path-of-newbie.ico`. Os outros tamanhos estão em `visual/novo/logo`.
- **Pinturas**: estão em [visual/novo/pinturas](visual/novo/LEIA.md). Cada uma vai para `assets` junto com a sua tela, dentro do `PicturePlace`, que não mostra nada enquanto ela não chega. O catálogo lê a da forja direto dessa pasta; quando ela for para `assets`, mude o endereço lá. Acampamento e mesa já estão lá, em `setup/SetupScreen.tsx`.

## Primeiro uso, assistente, build e Ajustes

![Primeiro uso](visual/telas/primeiro-uso-1440.webp)
![Criar o assistente](visual/telas/criar-bot-1440.webp)
![Importar a build](visual/telas/trazer-build-1440.webp)

- **Primeiro uso** (`setup/SetupWizard.tsx`): três partes, Sua IA, Seu assistente e Sua build. A primeira pergunta é se a pessoa quer uma IA; "Agora não" vai direto para a build. Idioma, spoilers e apelido já têm resposta e ficam no botão discreto do canto.
- **Criar o assistente** (`setup/BotStep.tsx`): oito bonecos e um nome, que começa vazio e sem sugestão. A escolha é a mesma peça de Ajustes e da conversa, `agent/BotPicker.tsx`.
- **Importar a build** (`bring/BringPlace.tsx`): link, arquivos, as fases em ordem de nível e o guia ao lado. É uma tela por cima das abas, não uma conversa. "Falta esta fase" só aparece quando os arquivos dizem que sobrou um intervalo de níveis entre eles (`bring/parts-ranges.ts`).
  - Serve igual ao primeiro uso, à aba Build vazia e ao Trocar de build, sem IA. Quem não tem os arquivos vê três passos (`bring/GuideSteps.tsx`), e o guia abre no navegador da pessoa, só quando ela aperta.
  - Outra build com o mesmo nome, classe e ascendência entra ao lado sem pergunta, e a tela oferece "Voltar para". Conteúdo igual é a mesma build (`build/same-content.ts`). O arquivo do Path of Building que o app acompanha atualiza no lugar enquanto for a mesma build. Com outra classe ou outra build (`build/another-build.ts`; só a ascendência diferente não decide, e na dúvida é outra), a nova entra ao lado, ou volta a que já veio daquele arquivo (`build/rested-builds.ts`; vale também quando a da tela é uma build pequena que cabe inteira na outra), e o aviso fica até a pessoa fechar, com "Voltar para" embaixo do texto.
  - Quem responde "Trocar para a nova" ou "Guardar como outra" fica com as duas, sempre. Com o mesmo nome, a nova ganha "(2)" na lista (`build/kept-cards.ts`).
  - Link dentro de uma página salva só é buscado quando a pessoa aperta. De várias páginas soltas juntas, a tela diz qual contou.
  - A lista já mostra a build que vai sair (`src/shared/poe2/build/parts-layout.ts`, o mesmo caminho da ferramenta da IA): nome, níveis, classe e ascendência, o que falta e o que veio repetido. Corrigir a ordem é mudar o nível ali mesmo.
  - Repetido é só o que tem conteúdo igual. Se a mesma fase vem em versões diferentes, fica a mais nova e a linha diz qual; entre finais do mesmo nível, uma já vem sugerida com o porquê. "Usar esta" troca com um clique, e a ordem de chegada nunca muda o resultado.
  - Arquivos de guias diferentes (o `link` de dentro de cada um) não se misturam: a tela pergunta qual guia usar, ou se é para juntar todos numa build só.
  - Sem link, ou com link só num deles, os nomes contam (`build/guide-names.ts`): se são de guias diferentes, a tela diz que **podem** ser dois guias e pergunta, com "Juntar todas numa build só" a um clique.
  - Fases com o mesmo nome e pontos bem diferentes não são chamadas de versões: entram todas, cada uma com os pontos e o nível, e dá para usar só uma (`build/same-name.ts`).
  - Arquivo estragado, grande demais ou de outra classe é uma linha com o nome dele e o motivo, e não para os outros (`bring/LeftOutFiles.tsx`).
  - A página do guia salva serve só para a lista de fases (`page-variants.ts`, que lê os botões que a pessoa vê): diz quais faltam baixar. Página sem fases diz isso, e a que não deu para ler também; na dúvida, nunca diz que falta algo. Página cortada, sem o fim, diz que não veio inteira.
  - Quem já tem build escolhe entre trocar e guardar como outra. As duas ficam guardadas, com um botão para voltar.

![Arquivos soltos](visual/build-sem-ia/arquivos-1440.webp)
![Sem arquivos](visual/build-sem-ia/passos-1440.webp)

- **Ajustes**: toda linha é `SettingRow`, `SettingOption` ou `SettingOpen`, dentro de um `SettingGroup`.

## Também vale em todas as telas

- Uma coisa grande por área; o resto fica quieto. Antes de acrescentar, tire.
- Sem título para o que já se entende olhando, e sem borda dentro de borda.
- Aviso é uma linha. A lista abre com um clique, e o app lembra se ela ficou aberta.
- **A conversa vem primeiro na coluna dela.** O que o app diz em cima das mensagens (item copiado, perguntas, versão nova) fica em até um terço do espaço; com mensagens na tela, vira uma linha. O resto abre com um clique por cima das mensagens, sem mover nenhuma. A conta está só em `shell/use-room-to-read.ts`, e `tests/poe2-room/room-to-read.spec.ts` mede a altura numa janela de verdade.
- **O item aberto na conversa** mostra sempre o nome e os botões do pé; só o meio rola, e o corte some aos poucos. Com pouca largura, Perguntar é só o ícone ao lado do X, e nome com mais de 20 letras fica menor e usa até três linhas. Um anel com dois números cabe sem rolar em 1440 × 900. Com Ajustar a busca aberto, Buscar toma o lugar dos botões do pé. A moldura de foco é só do botão, nunca do quadro. `tests/poe2-room/card-in-chat.spec.ts` mede isso. ![Antes e depois](visual/cartao-na-conversa/linhas-escolhidas-1440.webp)
- **O item fechado**, na conversa vazia ou em uma linha com mensagens, mostra sempre o nome, o veredito e o preço: o que não cabe ao lado vai para a linha de baixo, e nada sai pela borda. Sobre a Build, nome comprido usa a linha da base. ![Antes e depois](visual/cartao-na-conversa/fechado-defesa-1440.webp)

- **Arte da classe** (`art/ClassArt.tsx`): inteira, à direita. Com pouco espaço ela diminui e vai para a direita: o título nunca encosta na figura, e o rosto fica à vista também com a conversa aberta. As 37 pinturas (`assets/classes`) têm a mesma composição: metade esquerda escura, rosto e arma à direita.
- **Símbolo da classe** (`ClassSymbol`): para lugares pequenos, na cor do texto ao lado, com o nome escrito junto.
- **Símbolos** de um traço fino, em `shell/icon-shapes.ts` e `shell/ItemIcon.tsx`.
- **Moldura não imita material**: nada de pedra, metal, rebite ou borda dupla. O couro gravado é fundo, não moldura.
- **Número desconhecido** é "não informado", nunca zero. Se a conta da build falhou, uma frase e "Tentar de novo" ficam no lugar dos números.
- A Brasa (`shell/Ember`) é o desenho da espera e do vazio: a chama da vela dos bonequinhos, sem a vela, para se ler também a 16 px. `Moment` já a traz. São três quadros em `assets/brand/chama-1` a `3`, e com a animação desligada fica o do meio.
- No notebook (1093 × 615) nada fica coberto, cortado ou espremido: o que não cabe rola. Funciona também com o Windows em 125% e 150%.

## Faixa das telas

Jogando, Leveling, Build, Árvore e O que melhorar; o app abre na Jogando. Quando a campanha termina, o Atlas entra no lugar da Leveling e guarda dentro dele o começo do endgame e a campanha. O topo (`shell/ShellTop.tsx`) fica por cima da tela, sem fundo: a logo, as telas e quem está jogando, que abre o perfil. Navegador, Documentos e Minhas builds são três símbolos pequenos antes do nome, com o nome na dica e no leitor de tela; um ponto no Documentos diz que a IA terminou um. A tela aberta é a escolhida: creme, com a linha embaixo. Com pouco espaço saem os símbolos; no celular, a faixa desce para o pé.

À esquerda, a barra fina (`shell/ShellBar.tsx`) tem o bot, o relato de problema e os Ajustes. O bot abre e fecha a conversa, que é uma coluna e empurra a tela. Sem IA, o lugar do bot leva a escolher uma. O que uma tela precisa deixar livre está em `--shell-top` e `--shell-left`.

## Leveling

- O próximo passo é o título, com o botão de marcar. Embaixo vêm a estrada do ato, pintada, com quem viaja parado sobre o próximo passo, as gemas de agora e a linha dos atos. A brasa cheia é só o círculo do próximo passo.
- Na estrada, o feito é pequeno e só diz o nome na dica, o próximo é o maior, e o que falta tem nome e nível embaixo.
- A estrada anda com a mão, com a roda e com o teclado. Sozinha ela só vai ao próximo passo, e nunca enquanto a pessoa olha outro lugar: aí aparece "Voltar para o agora".
- Os nomes na estrada são curtos (`leveling/short-names.ts`); o nome inteiro fica sob o título ou na dica.
- Sob o passo há uma observação de até duas linhas, a mesma na Jogando e na segunda tela (`leveling/StepNote.tsx`). Com spoilers, a área e o chefe. Sem spoilers, uma pista sem nome nenhum e "Mostrar onde", que abre só aquele passo.
- Na Jogando, o passo entra no título quando não há ponto para gastar, e o "1" da árvore fica só no contorno; numa build com conjuntos de arma, esse contorno tem a cor do conjunto ou a brasa, nunca cinza. O cadeado ao lado do ato mostra o estado e abre a chave em Ajustes.
- Ao lado dos spoilers há dois jeitos de ver o mesmo plano: **Estrada**, que abre na primeira vez, e **Lista**. O app lembra (`levelingView`).
- **A Lista** (`leveling/CampaignList.tsx`) tem três alturas e mais nenhuma: ato em serifa grande, grupo em itálico com símbolo (Gemas, Peças, Campanha, Árvore) e linha. Só a linha de agora tem fundo e botão com palavra. Sem caixa em volta de linha, grupo ou ato.
- A Lista abre no passo de agora e depois só anda quando a pessoa pede. "Voltar para o agora" fica na linha do alto, para não cobrir nada. Ato concluído é uma linha que abre; o que ficou para trás continua embaixo dela.
- Sem spoilers, a Lista não tem "Mostrar onde" nem repete o lugar aberto na estrada.
- Sem IA, o plano sai da build nas mesmas telas: gema que entra e a que sai, peças com o que procurar e pontos com "Rumo a", na regra da aba Árvore. O que o guia não traz aparece escrito (`leveling/NotSaid.tsx`), uma vez por ato. Antes de o guia começar, só entram a gema e a peça única que o jogo já deixa usar.
- O nível de cada ato é aproximado e a tela diz: "mais ou menos" no ato e "Perto do" quando só o nível diz em que ato a pessoa está. O passo que só depende do nível deixa de ser o próximo quando fica mais de três níveis para trás; o bônus espera.
- A troca de habilidade sai das gemas da fase inteira. A principal fica até a nova poder ser usada ("Até lá, siga com"), e na dúvida a tela não diz troca (`leveling/guide-skills.ts`).
- Troca de fase só manda devolver o ponto que a fase deixa de usar. O que segue na build e muda de conjunto de armas é dito à parte, sem "devolver" (`leveling/guide-points.ts`).
- Com os pontos lidos do jogo, cada passo da árvore pede só o que falta, e o aviso de troca de fase também (`leveling/points-left.ts`). A árvore em que a pessoa está sai da fase do nível dela, ou da próxima quando ela já tem pontos que só a próxima usa. Devolver e pegar ficam no mesmo passo, e o plano nunca pede ponto que a pessoa não tem: o jogo não conta qual bônus da campanha foi pego, então só vale o que ela marcou ou o que os pontos gastos provam. Um bônus só vira o próximo passo quando se sabe que falta aquele: o registro do jogo está inteiro e não o tem, ou a pessoa disse que não tem (`leveling/bonuses-known.ts`, `next-step.ts`). Quando só se sabe quantos, o destaque é outro passo possível; ponto que talvez exista fica por último e diz "Só se tiver ponto sobrando". Cada bônus conta por si: faltar um com certeza não cala a dúvida sobre os outros. Depois de um "Não tenho", a linha só volta quando a pessoa sai do lugar de um bônus; entrar não pergunta. O que alguém entrega na cidade pode voltar duas vezes, na cidade e ao sair dela, porque o "Não" pode ter vindo antes da entrega. O app pergunta uma vez só, em uma linha, "Pegou todos os bônus até aqui?". Gema ou peça de nível que ainda não chegou nunca é o próximo passo; sem nada a fazer, o título é "Nada por agora". Marcar um passo de pontos vale para o nível daquela hora; mais adiante, o plano pede os novos.
- A peça de uma fase vale até a próxima começar. Numa build com dois conjuntos de armas, cada arma diz de qual é. Duas armas que trocam de lugar são um passo só, "Trocar os conjuntos de armas".
- Embaixo da gema aparece o que falta para ela funcionar: a ascensão que a dá, a arma que ainda não chegou e o Spirit que a campanha ainda não deu (`leveling/gem-warnings.ts`). Qualquer arma do tipo serve: o nível é o da arma do guia, e o texto diz isso. O Spirit é o mínimo que a build pede, com o que os pontos e as peças do guia mudam na reserva (`leveling/spirit-kept.ts`). Sai uma vez por nível, pela soma. Se a peça do guia dá Spirit sem dizer quanto, o aviso diz o que a campanha deu e que o resto vem das peças. Com uma linha de reserva que o app não sabe contar, não avisa.
- O leveling da IA nunca é apagado. O mesmo botão de texto vai para o do app e volta.

![Leveling, com a foto aprovada à esquerda](visual/telas/leveling-1440.webp)

## Painel de peças

O mesmo na Build, na Jogando e na segunda tela: `PieceBoard` sobre um `Leather` só. O lugar vazio mostra a silhueta (`shell/PieceFigure.tsx`).

As peças ficam como no inventário do jogo, em quadrados (`system/PiecePlaces.tsx`): mãos 2 por 4, peitoral 2 por 3 no centro, elmo, luvas e botas 2 por 2, cinto 2 por 1, anéis 1 por 1 dos dois lados do peitoral e amuleto 1 por 1 ao lado do elmo. Frascos e charms vão embaixo. O tamanho natural da foto diz quantos quadrados ela ocupa, e a escala é uma só para todas: nenhuma cresce para encher o lugar. Com arma de duas mãos, o outro lugar fica apagado. A marca de trocar fica no canto; a palavra só aparece quando o lugar é grande.

Um lugar que a build só descreve em texto não é vazio (`build/written-piece.ts`): mostra o desenho do tipo de peça, em tom de objetivo, com o nome curto que o texto der ou **Ver o que procurar**. Em foco, as linhas do autor. A foto só aparece quando o texto nomeia a base sem dúvida, ou é a do frasco que o nível da fase permite. Vazio é só o lugar de que a build não fala nada.

### O que você usa e o objetivo da build

As duas leituras nunca dividem um quadro sem dizer. `useOwnItems` traz só as peças que a pessoa copiou; `useGoalItems`, só as que a build pede na fase. Quem precisa das duas mostra as duas, cada uma com o nome. A conta de dados é `shared/poe2/live/own-and-goal.ts`.

- **Conjunto 1 e 2** aparecem só quando a build ou a pessoa tem segundo conjunto, nas cores da árvore. Só as mãos mudam. Os números são com as armas do conjunto mostrado; quando nenhuma habilidade funciona com elas, o título diz **com as armas do Conjunto 1**.
- A marca das duas setas diz que a peça da pessoa ainda não é a que a build pede. Só existe onde a build diz a peça e a pessoa já copiou a dela. Único vale pelo nome; as outras, pelo que dão. Anel serve em qualquer mão.
- **O que a pessoa usa e o objetivo** se distinguem como diz a primeira parte: couro e linha cheia de um lado, escuro e tracejado do outro.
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

A primeira tela cabe inteira: o nome sobre a pintura da classe, os nove números numa linha, o quadro de peças com **Você usa** e **Objetivo**, as habilidades e, à direita, a peça escolhida ao lado da que a build pede, com o que muda. Sem lugar para os nove, eles ficam em duas linhas. Rolando, vêm as fases, a conferência e as gemas em ordem.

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

![Build](visual/inteiro/build.webp)
![Build com a conversa aberta](visual/inteiro/build-conversa-aberta.webp)
![Build com nome longo](visual/inteiro/build-nome-longo.webp)
![Árvore de perto, com os nomes](visual/inteiro/arvore-com-zoom.webp)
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

![Árvore](visual/telas/arvore-1440.webp)
![Atlas](visual/telas/atlas-1440.webp)

À esquerda a foto aprovada, à direita o app. As duas usam o mesmo molde, `map-room/MapRoom.tsx`: o mapa é a tela inteira, e por cima dele ficam o título, a coluna do ponto à direita e a faixa embaixo. Tela em pé ou estreita: uma parte embaixo da outra.

- O mapa se ajeita no espaço livre entre as partes (`use-free.ts`), e o próximo ponto nunca abre embaixo de uma delas.
- A roda do mouse dá zoom só com o cursor no mapa; na coluna, ela rola a coluna.
- **Três pontos** ao lado do título guardam o que não é de todo dia. Eles abrem a lista na própria coluna, porque ali cabe a rota inteira com explicação.
- **Árvore**: o título diz quanto falta. "Você" e "Objetivo" trocam o que a coluna mostra. A legenda fica na faixa, e o conjunto 1 e o 2 têm sempre a forma e o número.
- **Atlas**: uma tela só para a árvore principal e as das mecânicas (`atlas/main/AtlasRoom.tsx`), e a faixa troca de uma para outra. No ponto com opções, a recomendada fica em brasa; até quatro aparecem na ordem do jogo, e com mais elas ficam em "Ver as outras".
- **Mestres do Atlas** (`atlas/masters`): o mesmo molde, sem mapa. No lugar dele, um mestre por vez e as 4 opções numeradas, com o porquê, a linha do painel do jogo e a marca de um clique. O título é a próxima opção. Na coluna, o efeito inteiro da aberta; as outras 8 só a pedido.

  ![Mestres do Atlas](visual/mestres/hilda-1440x900.webp)

- Caminho feito em creme, trecho até o próximo em brasa, o que falta em tracejado. No Atlas, só os três seguintes têm número.
- **Depois** lista todos os pontos com nome próprio que ainda faltam na rota, em ordem (`map-room/ThenList.tsx`). Os pequenos de caminho só contam no "a N passos". A lista rola dentro da coluna e esmaece no fim enquanto tem mais. O mouse numa linha acende o ponto no mapa; o clique leva até ele. No Atlas a linha diz também a opção a pegar, e o ponto escondido pela história continua "Ponto N".

**A ordem da ascensão** é um detalhe, e nunca um destaque: um número pequeno ao lado da moldura de cada ponto da build, sem fundo nem bolinha, para não parecer o próximo ponto da árvore. Só o próximo a pegar fica em brasa, e o que já foi pego vira um visto apagado. Com o mapa longe, o número que não cabe ao lado se afasta com uma linha fina. Onde a build não diz a ordem, não há número. A ordem mora só em `src/shared/poe2/live/ascendancy-order.ts`, e a IA lê a mesma.

**Pontos principais** são só etiquetas com os nomes, separadas por tipo, sempre na mesma ordem: Keystones, Dano, Defesa, Mana e recursos, Velocidade, Minions, Controle, Habilidades e Outros. Só aparece o tipo que a build tem.

- Fica em **Objetivo**, na coluna. No topo, quantos pontos; ao lado, em linhas discretas, atributos, joias e quantos pontos são novos.
- Cada tipo tem um símbolo, um nome curto e uma cor, no símbolo, no traço da etiqueta e na luz da árvore. Os três moram em `tree/point-kinds.ts`. A cor nunca vem sozinha.
- Nenhuma descrição na coluna: o que o ponto faz está na dica, que abre dentro da coluna para não tapar o ponto aceso na árvore.
- Clicar na etiqueta leva a árvore até o ponto. O nome do tipo acende todos os pontos dele e escurece o resto; clicar de novo desfaz.
- O pontinho de brasa marca o que é novo, só quando os novos são a menor parte.
- `tree/fit-labels.ts` reparte a altura: uma linha por grupo e as que sobrarem a partir do primeiro. O resto fica no **+N**, que abre ali mesmo. Com 130 pontos cabe sem rolar em 1440 × 900.

A regra dos grupos mora só em `tree/point-group.ts`, e o teste ao lado guarda a tabela de todos os pontos.

![Pontos principais](visual/042/lateral-da-arvore/nivel-95-1440-pt.webp)
![Um tipo aceso](visual/042/lateral-da-arvore/tipo-aceso-1440-pt.webp)
![Pontos principais no nível 12](visual/042/lateral-da-arvore/nivel-12-1440-pt.webp)

**Meu personagem** fica em **Você**: o próximo ponto, o que vem depois dele e a conta de pontos no pé. A correção do número, os números do personagem e o destino ficam nos três pontos.

## O que melhorar e Navegador

Na lista de sempre, uma coisa grande de cada vez, sobre a pintura da forja (`shopping/Showcase.tsx`): o que trocar, quanto a build ganha e a peça no medalhão. O resto fica no couro do canto, e clicar numa linha traz a peça dela para o centro, com o teclado junto. Um aviso do app empurra a forja para baixo, nunca fica sob ela.

- **Sem lista** (`shopping/WeakestPiece.tsx`), funciona sem IA nenhuma: entram as peças que a pessoa usa e a build troca. A aba abre na hora: o motor mede em segundo plano, uma por vez, e o app guarda a resposta (`wishes/wishes-in-turn.ts`). Sair da aba não para a conta, e a peça que a pessoa abre passa na frente. A que mais ajuda vem primeiro; primeiro o que falta para a build funcionar, depois a parte que ela cresce (`src/shared/poe2/improve/gain-worth.ts`). Enquanto mede, nenhuma linha troca de lugar.
- **Buscar melhorias** (`improve/FoundSteps.tsx`), no alto da aba, sem IA, é a tela do equipamento inteiro. No alto, os passos em fila, até cinco, na ordem do que mais ajuda: o que está quebrado ou mata, o que é de graça, a peça para comprar; o primeiro é o destaque. No meio, todas as peças no lugar em que o jogo mostra (`improve/WornBoard.tsx`), com o conjunto 2, as joias da árvore e o cinto embaixo. Ao lado, o que foi escolhido (`improve/PieceBeside.tsx`): as linhas de hoje, o que procurar com o ganho em dano e em defesa, e um botão só: **Aceitar na build**, **Mostrar na árvore** ou **Abrir a busca**.
- **O veredito de cada peça** (`src/shared/poe2/improve/piece-verdict.ts`) é Boa, Dá para melhorar, Trocar primeiro, Vazio, Ainda não vista ou Sem medida, sempre com desenho, palavra e uma razão curta. Só há Boa ou Dá para melhorar quando o motor mediu a peça, linha por linha, tirando cada uma (`src/shared/poe2/upgrades/line-roles.ts`). Uma linha que ajuda mas dá menos da metade do que uma peça realista teria no nível da pessoa é fraca, e a tela diz qual é o comum. Sem medida diz o que falta para medir. Nunca há nota nem medidor.
- **Joia que o app não viu nunca vira passo**: ele não sabe se o encaixe está vazio. No lugar há um aviso só, no quadro das joias. Encaixe vazio também não vira passo.
- **Na dúvida, o app diz que não sabe**: sem o dano da skill nenhuma peça é boa, e a tela conta como resolver. Linha só é fraca com menos da metade do comum, ou quando quase não ajuda e a troca dá bem mais. O que passa do que se precisa "já tem de sobra".
- **Nada muda de lugar enquanto procura** (`tests/poe2-room/worn-board.spec.ts`): as peças aparecem na hora, o lugar de cada passo e de cada razão já está guardado, e um passo escrito não troca de posição. **Parar** deixa o que já saiu, e a resposta fica guardada até a build ou as peças mudarem. Se o nível muda, a lista fica, mas diz que é de antes, e a busca no site já vai com o nível de agora; ela nunca se refaz sozinha. Com outro personagem ela some, e volta com o dele. Nada quebrado nem ganho achado vira uma frase: "Está tudo certo". Sem peças da pessoa, uma linha diz que os números são da build seguida. **As peças** volta para a lista de sempre.
- **Quem ainda não copiou nada** vê o equipamento vazio e, ao lado, os três passos para mostrar as peças. **Sem conhecer todas as peças do corpo** (`improve/CopyPieces.tsx`), o app não fala de resistência, atributo nem Spirit, e não manda comprar nada: um passo pede as que faltam, uma por linha, com **Está vazio** em cada uma e **O resto está vazio** no pé. Com "Avaliar itens copiados" desligado, diz e traz **Ligar**.
- **Nenhuma foto do jogo passa do tamanho real dela** (`pictures/own-size.ts`): num lugar maior ela fica do tamanho que é, nítida, no meio.
- **Só diz o que sabe** (`shopping/improve-state.ts`). "Troque" só com ganho medido. Sem ganho, a peça fica; sem resposta do motor, a tela diz que não mediu e traz **Medir de novo**. "Em dia" só com todas as peças que a build pede conhecidas e o personagem sendo o da build. Faltando peça, diz quantas e como copiar; com outro personagem em jogo, oferece a build dele. Enquanto não se sabe qual build é do personagem, não mede nada e pergunta: a conta sairia com a peça da build, não com a da pessoa. Ao mudar de nível ou de pontos, diz que mede de novo e tira o ganho antigo. Quando a pessoa desliga o acompanhamento, diz isso, e não que o nível mudou. A peça já medida aqui abre medida na coluna da Build. Uma pergunta sem resposta não prende a fila: depois de 45 segundos ela segue, e outra build passa na hora.
- **O que procurar** são as linhas que o motor mediu, ao lado das da peça de hoje. O que pode sair diz "pode perder".
- **Ver preço** escreve o pedido na conversa, e só a pessoa envia. Sem IA, abre o site de trocas no navegador dela.
- **Com lista** (`shopping/BuyingList.tsx`), a coisa grande é a peça para comprar agora: preço, o que muda, abrir o item, Comprei e Já vendeu. Num conjunto, cada peça à venda tem no canto o número da ordem, o preço e os mesmos três botões. As já compradas dizem o que falta fazer. Se não deu para guardar, o aviso aparece sob a peça grande. O cartão do item copiado fica ao lado da lista, nunca sobre os botões dela. Substitutas aparecem só como número.
- **Os três pontos** (`shopping/ShopMenu.tsx`) guardam o dinheiro que sobra, a conta das resistências, Montar minha lista e Últimos preços.

![O que melhorar, com a foto aprovada à esquerda](visual/telas/melhorar-1440.webp)

![Buscar melhorias, com o equipamento inteiro](visual/o-que-melhoro/equipamento-1440.webp)
![Navegador](visual/inteiro/navegador.webp)

## Documentos

As páginas que a IA monta ([plano](PAGINAS.md)). A IA só escreve texto; as peças são nossas (`poe2/documents`), e o arquivo baixado usa as mesmas peças e a mesma folha, `poe2-document.css`, que por isso só depende das cores do tema. Apagar não pergunta antes: o aviso com Desfazer fica no pé da tela, sem cobrir a lista. Os exemplos da lista vazia e o Continuar mandam a mensagem no clique; Pedir mudança só cita o documento no campo, porque falta a pessoa dizer o quê.

## Jogando, segunda tela e janela flutuante

A árvore acesa é o fundo inteiro da aba. Por cima dela: o próximo ponto no título, com o fim em brasa, e embaixo dele os pontos gastos e quanto falta; os números no pé; o quadro de peças no canto de baixo; e a pintura da classe entrando pela direita, por trás do quadro. O próximo ponto tem um clarão de brasa, e cada conjunto, o clarão da cor dele, com o nome ao lado (`tree/draw-light.ts`). Com a tela em pé ou estreita, as partes vão uma embaixo da outra.
À vista fica só o que falta para a fase. Clicar num ponto da árvore marca como pego, e clicar de novo desmarca; quando muda mais de um, uma frase curta diz quantos e traz Desfazer. O número para digitar, os pontos fora do caminho e o aviso de árvore antiga aparecem ao clicar no número; a dica dele também os diz, e o painel da skill repete os avisos. Quando o app está estimando, a linha diz "estimado" no lugar de "pontos". O texto ao lado diz de que são: "Faltam 18 pontos para a próxima fase". O tempo no nível fica em duas linhas curtas, e uma palavra do título nunca quebra no meio (`tests/poe2-room/next-point.spec.ts`).

A pessoa anda pela árvore com liberdade: arrastar, roda do mouse e pinça (sempre zoom, no ponto do cursor), dois dedos para o lado, setas, `+`, `-` e `0`. Os controles ficam no canto, sem caixa; o de voltar só aparece quando ela saiu do próximo ponto e chama de leve se ele mudou. Clicar no título também leva até ele. O mapa é o mesmo da aba Árvore (`tree/use-map-hand.ts`, `tree/use-map-wheel.ts`).

**Conjuntos de arma na fila.** Em qualquer zoom, o círculo do número tem borda grossa e número na cor do conjunto (1 índigo, 2 ouro velho), sobre um fundo escuro da mesma cor; o ponto comum é brasa. Círculo cheio é só a etiqueta do conjunto, que fica pequena no pé do número e some quando a do desenho já aparece. Números que se cobririam se afastam, com uma linha até o ponto. A legenda é uma peça só com os dois conjuntos (`playing/SetsKey.tsx`), parada no canto direito de baixo, logo acima dos números e à esquerda dos botões do mapa. Clicar num conjunto leva o mapa aos pontos dele; o lápis corrige o número. Nenhuma marca anda pelo mapa, e os nomes desviam dela. Na aba Árvore, o próximo ponto de um conjunto tem o anel da cor e, por fora, o de brasa. Nada disso existe numa build sem conjuntos.

**Pontos por conjunto.** A legenda diz quantos pontos cada conjunto tem do total ("24 de 24 pontos"), só com a etiqueta e sem o nome, que é do seletor das peças ao lado, e, tocada, recebe o número que o jogo mostra. Abaixo de 900 px de área sai a palavra pontos. Enquanto o app só supõe que um conjunto está sem lugar, a linha pede para conferir o número no jogo e não fala em devolver. Com mais pontos do que o jogo permite, ele diz que perdeu a conta, mostra "?" e pede o número dos dois conjuntos, sem ordem nenhuma. Com o número da pessoa, ou com o registro provando que os dois estão cheios, ela diz quantos devolver e quantos deles voltam depois; "Ver quais" troca a árvore para os pontos a devolver: número em quadrado claro com um sinal de menos, nunca o círculo dos que faltam pôr, e os dois nunca aparecem juntos. O que o app só supõe é dito como suposição. Fotos em `visual/pontos-por-conjunto`.

Quando o jogo mostra um nível novo, um bloco pequeno no canto da árvore diz o que a build pede a partir dele: o próximo ponto, as gemas e os suportes que entram (a skill principal primeiro) e a fase que começou. No máximo três linhas; o resto espera em "e mais N". Fica até a pessoa clicar em Feito, e o que não foi feito soma com o próximo nível. Se nada muda, não aparece. Nunca vai para a janela flutuante.

O bloco nunca cobre o próximo ponto: o mapa se centra no maior pedaço que sobra ao lado ou embaixo dele (`playing/uncovered.ts`). Num mapa pequeno, o bloco mostra só os desenhos e os nomes, e "Detalhes" abre o resto.

![Num notebook pequeno](visual/042/junta-4/jogando-nivel-1093x614.webp)

Embaixo do próximo ponto, uma linha apagada diz a coisa mais próxima que a build vai pedir e a pessoa ainda não tem: "No nível 31 você vai precisar de 62 de Inteligência, tem 48". É uma por vez e some quando está resolvida. O clique abre "Onde conseguir" por cima da árvore, com no máximo quatro lugares calculados pelo motor. Se parte do número é da build, a linha diz.

![O que a build vai pedir](visual/043/junta/jogando-o-que-vem-1440x900.webp)
![Onde conseguir](visual/043/junta/jogando-onde-conseguir-1093x614.webp)

O Spirit aparece como "pedido / tem", nunca como sobra negativa. Quando não cabe, o número fica vermelho e uma frase embaixo diz o que desligar ou quanto conseguir. Se o app não sabe as recompensas da campanha, a frase diz quanto as skills pedem, quanto o app contou e para ver no jogo, e não manda desligar nada. Ela é a única que fala de Spirit: a linha em cima dos números deixa de citar.

![Spirit que não cabe](visual/043/preparar/jogando-spirit-nao-cabe-1440x900.webp)

Depois que o personagem morre, uma linha calma embaixo do próximo ponto oferece ajuda, por até meia hora. O clique mostra, por cima da árvore, no máximo dois pontos fracos e um botão que escreve a pergunta na conversa, sem enviar. Sem vermelho, contador ou som, e várias mortes seguidas são um convite só. O tempo no nível e desde quando a pessoa joga hoje ficam apagados perto dos pontos; o que o app não sabe não aparece. Nada disso vai para a segunda tela nem para cima do jogo.

![Depois de morrer](visual/043/junta/jogando-ajuda-aberta-1440x900.webp)

Só um aviso por vez em Jogando, nesta ordem: ajuda depois de morrer, subir de nível, o que vem depois. Os outros esperam a vez. O que a pessoa abre fica até ela fechar, e nada cobre o próximo ponto (`playing/PlayingPanel.tsx`).

Em janela pequena, Jogando nunca rola sozinha e o próximo ponto fica à vista. Item copiado e novidade de nível (com a fase) dividem um lugar só, no alto da coluna: o mais recente aberto, o outro numa linha que abre com um clique (`playing/PlayingHappened.tsx`).

A ascendência e o aviso da vez são uma linha cada, de ponta a ponta embaixo do ponto. No notebook, com uma delas à vista, o tempo de jogo espera e a pintura recua, para o título caber numa linha e a árvore aparecer (`tests/poe2-room/close-quarters.spec.ts`).

O dano por segundo é o primeiro número, e só aparece quando há um número de verdade.

Sem o acompanhamento do jogo, o rótulo diz também a fase, e o convite para ligar é um link sob a conta. Sem build, a aba é o começo: trazer a build.

![Jogando](visual/090/junta/ranking-em-jogando-1440.webp)
![O que mudou no nível](visual/042/subir-de-nivel/jogando-um-nivel-1440x900.webp)
![Segunda tela](visual/inteiro/segunda-tela.webp)
![Segunda tela com a conversa](visual/inteiro/segunda-tela-com-conversa.webp)
![Segunda tela em pé](visual/040/final/segunda-tela-em-pe-1080.webp)
![Janela flutuante](visual/inteiro/janelinha.webp)
![Janela flutuante com o item copiado](visual/inteiro/janelinha-item.webp)

A janela flutuante só mostra: a conversa é no app e, se a pessoa quiser, na segunda tela.

### Resposta por cima do jogo

Ao copiar um item com o jogo na frente, um cartão aparece ao lado do cursor. Ele some sozinho, ou quando o cursor se afasta do item. O valor vem logo abaixo do nome, do mesmo tamanho da resposta; são as duas únicas coisas grandes. Depois vêm até três motivos e o lugar da peça. O cartão não tem botão nem movimento, e as palavras são as mesmas do cartão no app (`glance/OverView.tsx`).

O lugar do valor já nasce com a altura final, com "vendo no site de trocas", e completa sem mover o resto.

![Item com valor](visual/inteiro/cartao-sobre-o-jogo.webp)
![Nada guardado ali](visual/042/peca-em-uso/cartao-novo-escuro-1440.webp)

### Painel por cima do jogo

F6 abre e fecha. Mostra quatro coisas, de cima para baixo: o último item com o valor, a única coisa grande; quanto valem Divine e Chaos; até três itens copiados antes, do mais caro ao mais barato, sem soma; e o próximo ponto da árvore. É um couro só, como o cartão, sem botão nem movimento (`glance/PanelOver.tsx`).

- **O valor é o do cartão:** o mesmo componente, com as mesmas palavras e a mesma confiança.
- **Cada item tem a idade do valor.** "Do mais caro ao mais barato" só aparece quando o app sabe a cotação de todos; sem ela, ficam na ordem das cópias.
- **Item sem valor diz por quê:** busca desligada, aviso do preço ainda não lido, ou o app ainda não sabe.
- **O que falta vira uma linha,** com o que fazer: copiar um item, trazer a build ou responder no app.
- **Quatro lugares,** todos longe de vida, mana, minimapa e efeitos. O lugar cresce com a altura do jogo, então vale em tela larga (`src/shared/poe2/windows/panel-place.ts`). Onde a altura é pouca, a lista perde linhas. O painel encolhe até 10% para mostrar pelo menos um item, como em 1080p à direita, onde encolhe 3%.
- **Nunca cobre o cartão:** o cartão vai para o lado. Se a tela não tem lugar para os dois, fica o cartão.

![Painel](visual/painel-jogo/painel-1920.webp)
![Com o cartão do item](visual/painel-jogo/com-o-cartao-1920.webp)
![Com a busca de preço desligada](visual/painel-jogo/busca-desligada-1920.webp)
![Sem build e sem item](visual/painel-jogo/sem-nada-1920.webp)
![Em tela larga](visual/painel-jogo/tela-larga-3440.webp)
![Em Ajustes](visual/painel-jogo/ajustes-1440.webp)

### Busca por cima do jogo

Três versões do que o Ctrl+C abre: **simples** (o cartão), **média** (uma coluna) e **completa** (uma janela). As duas que buscam são a mesma janela e as mesmas peças (`glance/WholeItem.tsx`); só o arranjo muda, em `styles/poe2-whole-over.css`.

A completa tem duas colunas no mesmo couro do cartão: à esquerda, as linhas do item, com mínimo e máximo; à direita, o que está à venda (`glance/WholeItem.tsx`). A peça é a mesma de Ajustar a busca (`copied-item/SearchByLines.tsx`). O jogo escurece um pouco atrás, para a pessoa ver que o mouse não é dele agora.

- **Cada anúncio cabe em até duas linhas** (`copied-item/AdsForSale.tsx`): preço, há quanto tempo, nível do item e só o que muda do item da pessoa. O pior vem primeiro, em vermelho; o melhor, em verde. "Igual ao seu" só quando todas as linhas do item foram buscadas e lidas e o anúncio não tem outras. Senão, "Igual nas linhas buscadas". O que o anúncio tem a mais vem depois, em "Também tem:". Clicar abre todas as linhas buscadas e as que ele tem a mais.
- **O valor fica no alto,** com as palavras do cartão simples, e não muda com a busca da pessoa. Embaixo de quantos há à venda, a lista diz de que busca é.
- **Linha da base** diz "Da base do item", porque o item pode ter outra com as mesmas palavras. Item com runas diz no fim da lista que elas ficam de fora.
- **Os dez cabem em 1920 sem rolar,** e pelo menos sete em 1440. `tests/poe2-room/whole-list.spec.ts`
- **Jogo de pouca altura** (até 820, como 1093 × 614 e 1366 × 768): o topo, a margem e o Buscar cedem espaço às linhas do item. Nenhuma letra diminui e nenhum alvo tem menos de 28. Em 1093 cabem sete linhas na completa e seis na média. Mais alto que isso, nada muda. Vale pela altura da janela, e não do monitor, porque a prévia em Ajustes é reduzida.
- **Barra de tarefas:** o Windows encolhe a nossa janela no tanto que ela ocupa, mesmo com o jogo na tela toda. A busca é desenhada no tamanho que a janela tem, com a barra embaixo, em cima ou ao lado: Buscar e fechar sempre inteiros, e o resto rola. O lado do inventário é contado pelo jogo inteiro. Sem barra, nada muda. `tests/poe2-room/whole-fits.spec.ts` (na página de prova, `&bar=bottom`, `top`, `left` ou `right`).
- **Menos de 540 de altura,** como 1366 × 768 com a letra do Windows a 130%: na média, as linhas e os anúncios dividem o que sobra, cada um com a sua rolagem.
- **Nenhum anúncio com o preço do valor:** uma frase curta embaixo de "à venda" diz por quê, como "O preço é mais alto que os 10 mais baratos.". Com "a partir de" ela diz "É uma estimativa por baixo. Pode valer mais.", e com "até", "É uma estimativa por cima. Pode valer menos.". Estas duas cabem sempre em uma linha.
- **Sem resposta do site:** o aviso conta quanto falta, e o Buscar fica apagado até lá. Depois diz "Já dá para buscar de novo.".
- **Lugar:** do outro lado do item copiado, fora de vida, mana e efeitos (`src/shared/poe2/windows/whole.ts`).

A média vai de cima a baixo, encostada no inventário do jogo e sem cobrir o baú:

- **Lugar pela altura do jogo,** porque os painéis dele crescem com a altura: 666 de largura cada um em 1080. A coluna tem de 380 a 440. Quando os dois painéis deixam menos que isso, como em 1440 × 900, ela encolhe até 320. A pessoa empurra pelo topo ou com ← e →, e o app guarda o lugar.
- **De cima a baixo:** item, valor, quantos à venda e de que busca, margem, linhas, Buscar e anúncios. Cada linha tem a caixa, o texto e o mínimo; aberta, mostra também o máximo. O texto da linha nunca é cortado: sem espaço, quebra em duas fileiras.
- **Quatro anúncios sempre à vista:** com muitas linhas, quem rola são elas. Os dez cabem em 1920. O nível do item só aparece no anúncio aberto.
- **Em volta escurece menos** que na completa: ver o inventário e o baú é o motivo de escolher a coluna.

![Completa em 1093](visual/ajustes-0161/linhas-completa-1093-depois.webp)
![Média em 1093](visual/ajustes-0161/linhas-media-1093-depois.webp)
![Sem resposta do site](visual/ajustes-0161/sem-internet-media-1440-depois.webp)
![Nenhum com o preço do valor](visual/ajustes-0161/valor-acima-completa-1440-depois.webp)
![Valor a partir de](visual/ajustes-0161/a-partir-de-completa-1440-depois.webp)
![Valor até](visual/ajustes-0161/ate-media-1440-depois.webp)
![Completa em 1024 com a barra embaixo](visual/tela-baixa/completa-1024-barra-depois.webp)
![Completa no Windows, em 1024 com a barra](visual/tela-baixa/windows-2025-depois.webp)
![Média em 1366 × 768 a 125% com a letra a 130%](visual/tela-baixa/media-840-letra-130-depois.webp)

Nos Ajustes, as três ficam lado a lado (`settings/CopyVersions.tsx`). A prévia é a versão de verdade, com um item inventado, sobre um desenho nosso da tela do jogo (`settings/GameScene.tsx`), reduzida. Clicar escolhe; "Ver grande" mostra antes de escolher.

### A peça em uso

O item copiado só é comparado com o que a pessoa disse que usa, por personagem. Sem peça guardada ali, o cartão diz isso, mostra o que o item dá e chama a peça da build que a pessoa segue. Nunca diz "não melhora" nem "pode descartar" por causa dela.

Trocar de tipo de arma também entra na conta, com o antes e depois: uma arma de duas mãos é comparada com as duas mãos de hoje, e o que não pode ficar ao lado da nova sai junto. O cartão diz tudo o que sai. "Não serve para a sua build" só aparece quando a skill pede outra arma ou o escudo. Quando sobra uma mão vazia, o cartão avisa que com algo nela pode melhorar, e nunca diz "Pode descartar" por essa conta. Se uma das peças que sairiam é da build, e não uma que a pessoa disse usar, não há comparação: o cartão diz qual mão ele não sabe. Quem usa uma arma de duas mãos e copia escudo, foco ou aljava não vê conta: o cartão diz que a arma ocupa as duas mãos e mostra o destino da build. Se o item vai junto com outra arma, como a aljava com o arco, a resposta é que não dá para comparar. O app não inventa o par.

Ctrl+C duas vezes no mesmo item, em até dois segundos e com o jogo na frente, guarda a peça. O cartão diz o lugar e o que saiu; o Desfazer fica no app. Uma linha ensina o gesto até ele ser usado. Em anéis, charms e mãos, ao lado do Desfazer há "Era o Anel 2": troca o lugar na hora, e volta ao outro o que estava lá. A peça fica com o personagem em jogo, ou com a build escolhida à mão enquanto o jogo não disse quem é. Com os lugares iguais cheios, sai a peça confirmada há mais tempo, nunca a que a pessoa acabou de confirmar; copiar duas vezes uma peça já guardada também confirma. Sem nenhuma confirmada nos últimos dez minutos, sai a do lugar comparado. Uma arma nova troca a do primeiro conjunto, menos quando essa acabou de ser confirmada e as duas cabem nas mãos; só vai para o segundo quando a build usa ali uma arma daquele tipo e o lugar está vazio.

![Guardado](visual/042/peca-em-uso/cartao-trocou-1440.webp)

Na aba Jogando, com a conversa ao lado, a resposta fica embaixo do equipamento e se lê sem rolar em 1440 × 900 (`copied-item/CopiedBrief.tsx`): veredito, valor, de quem é o lugar, até quatro números em duas colunas e os botões. O que piora e não coube é contado em vermelho. Enquanto ela está aberta, saem os números de baixo e os frascos, e as peças não encolhem. "Ver tudo" abre o cartão inteiro por cima e diz quantos avisos ele tem. A conversa guarda só uma linha: o nome, o veredito e Perguntar.

![Uma resposta só](visual/044/telas/jogando-item-1440x900.webp)
![Com tudo o que pode ter](visual/044/telas/jogando-item-cheio-1440x900.webp)
![No notebook](visual/044/telas/jogando-aviso-1093x614.webp)

### Comparar os itens copiados

Embaixo do item copiado, em Jogando, "Comparar os 10 copiados" abre a lista por cima da aba. O link fica mesmo depois de fechar o cartão. A lista mora ali porque é onde a pessoa está ao voltar do mapa; Últimos preços, em O que melhorar, é só de preço, guarda dez e atravessa os dias.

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

Depois da resposta, e só quando ela não é "Vale usar", o cartão pode ganhar uma linha: "Guarde para a sua Lich: +12% de dano". "Pode descartar" e "Vale vender" viram "Guarde"; as outras respostas ficam. O lugar da linha já nasce com o cartão, então nada se mexe. Sem peças ou pontos daquele personagem, a linha termina em "sobre a build pronta", e essa parte nunca é cortada. Se o cartão já sumiu, ela fica só em "Últimos preços". No cartão curto ela fica junto do veredito, sem rolar. A frase que termina em dois-pontos ("Outras builds procuram isto:") vem sempre colada na lista que anuncia.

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

Um único é buscado do mesmo jeito, pelo nome, pela base e só pelos números que variam nele. Até a resposta chegar, ou sem ela, aparece a **média do nome**, dita assim. Único sem número que varia fica com a média. Nunca há uma segunda busca sozinha: com poucos, o cartão diz e oferece Refinar o preço.

![Único com valor próprio](visual/042/ultimos-valores/unico-valor-1440.webp)
![Único enquanto busca](visual/042/ultimos-valores/unico-buscando-1440.webp)

![Faixa de valor](visual/042/valor-dos-itens/faixa-1440.webp)
![Faixa de valor por cima do jogo](visual/090/valor/jogo-faixa.webp)
![O site recusou](visual/042/valor-dos-itens/recusado-1093.webp)
![Empilhável](visual/042/valor-dos-itens/pilha-1093.webp)
![Em Ajustes](visual/042/valor-dos-itens/ajustes-1440.webp)

Em "Vale vender", uma linha discreta diz por quanto anunciar: rápido e com calma, em números redondos e na mesma moeda, a principal ou, se arredondar mudar mais de um décimo, a menor. Sem outra busca e sem prometer que vende. Quando a frase inteira não cabe, sai o "Para anunciar" e ficam os dois números: o rápido sozinho pareceria ser o valor (`prices/OneLine.tsx`). Com confiança baixa a linha não existe.

**Refinar o preço** fica só no cartão dentro do app, embaixo do motivo. Depois do clique o lugar dele diz só o resultado ("A confiança subiu."), nunca como a busca foi feita, sem mexer no resto.

![Confiança boa por cima do jogo](visual/061/valor/sobre-o-jogo-boa-1440.webp)
![Antes de Refinar o preço](visual/061/valor/no-app-antes-1440.webp)
![Depois de Refinar o preço](visual/061/valor/no-app-depois-1440.webp)

![Para anunciar](visual/044/outra-build/anunciar-1440.webp)

### Últimos preços

Nos três pontos da aba O que melhorar, por cima dela: os dez últimos itens que tiveram valor, guardados só neste PC. Aparecem três; "Ver todos" abre o resto, com as outras ligas embaixo, cada uma com o nome dela.

- Clicar abre a resposta que o item teve, com há quanto tempo. Nada é buscado sozinho; "Buscar outra vez" some em item de outra liga e, com a busca desligada, dá lugar ao botão que liga ali mesmo.
- Se a nova busca não der certo, o valor antigo e a data dele ficam.
- Com o relógio do PC mudado, a idade vira "sem data certa". A ordem é a das cópias.
- Em Jogando, "Últimos preços" embaixo do item copiado leva à lista.

![Lista](visual/042/ultimos-valores/valores-lista-1440.webp)
![Resposta guardada](visual/042/ultimos-valores/valores-resposta-1093.webp)
![Ligação em Jogando](visual/042/ultimos-valores/jogando-ligacao-1440.webp)

## Conversa

![Conversa nova](visual/inteiro/conversa-nova.webp)
![Conversa em andamento](visual/inteiro/conversa.webp)
![Histórico](visual/inteiro/historico.webp)
![Cartão de troca](visual/inteiro/cartao-de-troca.webp)
![Plano em passos](visual/inteiro/plano-em-passos.webp)
![Avisos e entrada na conta](visual/inteiro/avisos-e-entrada.webp)

### Conversa solta (0.5)

- **Escrever enquanto a IA responde.** O Parar fica sempre no canto direito; o Enviar só aparece ao lado quando há algo escrito. O que espera fica numa caixa em cima do campo, com uma lixeira em cada mensagem. Numa janela baixa a caixa vira uma linha.
- **Duas conversas.** O histórico diz “Respondendo”, “Pronta” ou “Precisa de você” antes da data. Fora dele, só um ponto no botão do histórico. A terceira espera uma terminar, e o app diz por quê.
- **Achar.** Uma lupa no topo, só com conversa aberta, e Ctrl+F.
- **Três sugestões**, uma linha cada: o que acabou de acontecer, depois a build, depois as de sempre. Só enchem o campo.
- **Memória da IA e Frases prontas** são uma página de Ajustes. O botão das frases só existe para quem tem alguma. A página tem, nesta ordem, Seus personagens, O que a IA lembra sobre você e Frases prontas. Quando a IA anota, a conversa não mostra nada: a linha aparece na Memória da IA com a marca "nova" até ser vista. A página não conta linhas nem palavras, e não explica como funciona por dentro.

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
- Remover uma build pergunta antes, na própria linha. As conversas e o Atlas dela ficam.
- A conversa de outra build oferece a troca no lugar do campo de escrever.
- Se o jogo mostra outra classe e há build para ela, o app oferece a troca uma vez. Nunca troca sozinho.
- O campo de escrever não diz se há spoilers: a escolha fica em Ajustes.

![Lista de builds](visual/inteiro/minhas-builds.webp)
![Conversa de outra build](visual/inteiro/qual-build.webp)

## Primeiro uso, build e Ajustes

Dá para pular a escolha da IA. A conversa então diz que só ela precisa de uma, com um botão para escolher; o lado direito inteiro funciona sem IA.

O primeiro uso termina em **Recursos enquanto você joga**: uma chave por coisa, tudo ligado, e a pessoa desliga o que não quiser.

- A lista mora só em `src/renderer/src/poe2/ready-to-play/things.ts`. O passo, a tela de quem atualiza, os Ajustes e os botões que ligam ali mesmo leem dela. No máximo seis linhas.
- Cada linha diz o que a pessoa ganha e o que é lido ou enviado. O resto fica em "Saber mais", com as palavras dos Ajustes.
- Nada muda antes do botão. Fechar no meio não liga nada.
- O acesso da IA fica embaixo, separado, com o padrão de hoje marcado. Nunca é escolhido pela pessoa.
- Quem atualiza vê a mesma tela uma vez, só com o que está desligado. O que a pessoa desligou de propósito aparece, mas fica fora de "Ativar tudo".
- Barrar a pessoa por algo desligado pede um botão que liga ali (`TurnOnHere`), nunca só o caminho até os Ajustes.

![Primeiro uso](visual/inteiro/primeiro-uso.webp)
![Importar a build](visual/inteiro/ordem-das-builds.webp)
![Sem build](visual/inteiro/sem-build.webp)
![Ajustes](visual/inteiro/ajustes.webp)
![Perfil](visual/inteiro/perfil.webp)
![Chave de API com a empresa escolhida](visual/inteiro/contas-de-ia-chave.webp)
![Contas de IA](visual/inteiro/contas-de-ia.webp)

**Relatar um problema** é o besouro ao lado da engrenagem. A janela segue o desenho aprovado (`visual/novo/relatar.webp`):

- Em cima, o tipo (`Choice`). A frase do campo muda com o tipo.
- Um campo só e grande, com as fotos dentro. No canto dele, três símbolos com o nome na dica: fotografar o app, adicionar foto e o microfone. Foto colada ou arrastada também entra. Gravando, o campo ganha contorno de brasa e a palavra "Gravando".
- Ninguém escolhe a tela: a de onde a janela foi aberta vai com a versão e o Windows, aparece em Ver e sai com a mesma caixa.
- Vai junto é uma lista de linhas finas com caixas de marcar. O que o app não tem não aparece. Build e conversa começam desmarcadas.
- Um botão principal, Enviar. Salvar arquivo só aparece quando não deu para enviar, ou em Ver.
- Em janela baixa, a linha do Enviar fica presa embaixo e o resto rola por trás dela. O que o app responde aparece junto dos botões.
- Quando o botão apertado some, o teclado continua dentro da janela.
- Meus relatos diz a situação em uma linha e a resposta embaixo.
- Um ponto no besouro diz que um relato não saiu, está na fila ou teve conserto ou resposta.
- Depois de uma queda, a oferta é um aviso do topo, como os outros.

![Relatar um problema](visual/inteiro/relatar.webp)
![Janela de 1093 com tudo a 130%](visual/inteiro/relatar-1093-130.webp)
![Na fila, logo depois de Enviar sem internet](visual/inteiro/relatar-fila.webp)
![Meus relatos](visual/inteiro/relatar-meus.webp)
![Depois de uma queda](visual/inteiro/relatar-queda.webp)

## Versão nova

O aviso fica com a conversa e muda no mesmo lugar: saiu, baixando, pronto, esperando o jogo fechar, instalando e falhou. Cada passo pede um clique.

![Baixando](visual/inteiro/versao-nova.webp)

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
- No jogo, o que a build procura usa a brasa do app: única da build no tom mais forte, com som; a base da build em seguida; peça parecida só com borda e fundo. O resto fica como o filtro da pessoa manda. Nada some sem um clique da pessoa, ou sem ela ligar Limpar automaticamente. Nome, classe ou comando sem prova fica fora do arquivo (`filter-rules.ts`).
- Os avisos novos seguem a regra dos outros: um por vez, em uma linha, abertos por quem quiser. O de recarregar só vem quando muda a faixa de nível, a fase, a build ou o filtro de baixo; uma peça nova muda o arquivo em silêncio.
- A limpeza vai em seis etapas, um por personagem. A sugestão é uma só, a do momento, e espera a IA acabar de responder; "Agora não" vale até a etapa seguinte. Depois dela, "Está escondendo demais" fica no aviso por meia hora, e sempre na página. A página diz a etapa em palavras e o que some nela.
- Versão nova do NeverSink: uma frase e "Usar a nova", em Ajustes, Filtro, e uma vez em Jogando. "Agora não" cala o aviso de Jogando até a versão seguinte; em Ajustes ele fica. "Voltar para o de antes" mora na mesma linha. Trocada pela IA a pedido, vira a linha com Desfazer na conversa.
- Antes de "Esquecer", Ajustes mostra duas listas curtas, "Apaga" e "Fica". Quem muda o que `forgetMe` apaga muda as listas.
- Últimos avisos fica atrás do sino, com as ferramentas de Jogando, e em Ajustes, Avisos: no máximo doze, hora à direita, a linha inteira é o botão. O sino não conta nem pisca.
- O lembrete dos vendedores tem "Não lembrar mais" no próprio aviso e a mesma chave em Ajustes, Avisos.

## O aviso do preço e da contagem

- **Uma tela só** (`told/`), "Antes de começar": o que o app busca no site de trocas e as estatísticas de uso, cada um com o seu Desligar ali mesmo. O das estatísticas tem no máximo três linhas, e o resto mora em Ajustes. O link abre as regras oficiais no navegador.
- **Primeiro uso:** vem depois de trazer a build. **Quem já usava o app** vê a mesma tela uma vez, só com o que falta saber, e com a escolha que já tinha.
- Desligou, a tela diz onde liga de novo e só sai quando a pessoa aperta Entendi ou Continuar.
- Só conta como visto com 90% de cada um à vista. Antes disso nada sai, e quem não viu recebe a tela depois (`tests/poe2-room/told-first-run.spec.ts`).
- **O que não coube avisa:** em toda tela do primeiro uso, "Tem mais embaixo" aparece enquanto há o que ler, e apertar desce.
- **Ajustes:** Geral tem a chave do preço; Dados e limpeza tem a da contagem, com o texto inteiro. Desligada, a linha diz que nada sai. Se o PC não guardou, diz isso e oferece tentar de novo, que pede sempre para desligar, nunca para ligar.
- Sem endereço ou numa cópia que não conta, a contagem não aparece. As provas estão em `told/Told.fixture.tsx`.

![Primeiro uso](visual/aviso-preco/primeiro-uso-1440.webp)
![Primeiro uso, em inglês](visual/aviso-preco/primeiro-uso-ingles-1440.webp)
![Desligadas ali mesmo](visual/aviso-preco/desligadas-1440.webp)
![Janela pequena a 130%](visual/aviso-preco/primeiro-uso-1093-em-130.webp)
![Ajustes, preço desligado](visual/aviso-preco/ajustes-desligada-1440.webp)
![Ajustes, preço desligado e não guardado](visual/aviso-preco/ajustes-nao-guardou-1440.webp)
![Ajustes, contagem ligada](visual/contagem/ajustes.webp)
![Ajustes, contagem desligada](visual/contagem/ajustes-desligada.webp)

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
- A marca do caminho em uso não tem moldura e fica ao lado do nível em Build, Árvore e O que melhorar, e sob o anel de pontos em Jogando. Só existe quando a build tem mais de um caminho. O botão ao lado dela volta ao original com um clique.
- Em Minhas builds, "Caminhos" abre a lista dentro da própria tela, e apagar pergunta no próprio cartão.
- Enquanto a IA pede permissão, em janela baixa os avisos somem para dar lugar ao pedido.
