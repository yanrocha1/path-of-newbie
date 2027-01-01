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
- **Bonequinhos**: oito, no estilo tinta e guache, em `bonecos` (`bonecos-quadros` mostra todos). `nome-parado.webp` é o quadro parado; `nome-tira.webp` tem seis quadros de 256 px lado a lado, tocados uma vez com o mouse ou o foco, cerca de 850 ms, voltando ao parado. Sem nome na tela: a pessoa dá o nome. Nas fotos das telas ainda aparecem os desenhos antigos.
- **Movimento discreto**: o próximo ponto respira, faíscas raras nas pinturas, o bot se mexe quando responde. Nada disso com "reduzir movimento" ligado.
- **Contraste**: o menor nas telas do app é 5,7:1.

- **Pinturas** das telas em `pinturas`: estrada e viajante (Leveling), atlas, forja (O que melhorar). As do primeiro uso (acampamento) e de Importar a build (mesa) já estão no app, em `src/renderer/src/poe2/assets`. A foto de `primeiro-uso` usa o mesmo acampamento de `criar-bot`.
- **Logo**: o mascote de sempre, melhorado, espiando por cima do mapa, em `logo` (as fotos ainda mostram o antigo). `mascote-*.webp` no topo do app, com o nome escrito em texto; `icone-*.png` e `path-of-newbie.ico` no Windows; `tira.webp` tem seis quadros de 256 px, tocados uma vez com o mouse ou o foco, cerca de 920 ms: ele levanta os olhos, pisca e volta.
- **Tamanho**: as telas saem cerca de 15% menores que nas fotos, com texto de no mínimo 12 px, e a pessoa aumenta ou diminui.
