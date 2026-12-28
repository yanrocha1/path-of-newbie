# Visual novo: referência

Fotos e estilo do desenho escolhido em 28/12/2026. São desenhos com dados inventados, não o app rodando. O código vai para `src/renderer/src/poe2`; quando as telas estiverem prontas, esta pasta sai.

- **Cores, letras, espaços e cantos** ficam no `:root` do `sistema.css`; posição e tamanho, no `telas.css`. A foto `sistema` mostra as peças.
- **Brasa cheia aparece uma vez por tela**, no próximo passo. Escolhido é creme. Ganho sobe em verde, perda desce em coral, sempre com seta.
- **Conjunto 1 é losango índigo e conjunto 2 é hexágono ouro velho**, sempre com o número.
- **As peças têm a mesma grade** em `jogando` e `build`: quatro colunas por três linhas. O couro gravado é um desenho só, atrás do quadro inteiro; nenhuma peça tem fundo próprio.
- **Build é um quadro só** com o seletor "Você usa / Objetivo" (`build` e `build-objetivo`). O que a pessoa usa é linha cheia com números de hoje; o objetivo é tracejado com números da build. A comparação da peça fica à direita, sempre com os dois lados.
- **Ajustes** seguem a organização da janela atual do app, com as peças novas.
- **`arvore` e `atlas` usam o mesmo molde**: título em cima do mapa, coluna do ponto à direita, faixa embaixo. No endgame, a aba Leveling vira Atlas.
- **Barra da esquerda** só com ícones: os bots da pessoa (pode ter vários), o mais, o besourinho e os Ajustes. Sem IA (`sem-ia`), fica só o mais.
- **O chat é uma coluna** (`chat`) que abre ao clicar no bot e empurra a tela; nunca janela flutuante.
- **Bonequinhos**: oito, sem nome na tela; a pessoa dá o nome. Cada um tem um movimento curto com o mouse ou o foco (`bonecos-movimento`). Os desenhos de `bonecos` e a logo são provisórios.
- **Movimento discreto**: o próximo ponto respira, faíscas raras nas pinturas, o bot se mexe quando responde. Nada disso com "reduzir movimento" ligado.
- **Contraste**: o menor nas telas do app é 5,7:1.

Em `leveling`, `atlas`, `primeiro-uso` e `criar-bot` o espaço vazio é o lugar de uma pintura que ainda não entrou.
