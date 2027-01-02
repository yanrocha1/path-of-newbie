# Painel por cima do jogo: três exemplos

Só desenho; nada do app mudou. Um botão abre o painel e o mesmo botão fecha. Itens e valores são inventados.

| Exemplo | O que mostra | Tamanho em 1920 × 1080 |
| --- | --- | --- |
| **Simples** | Valor do último item copiado, com a confiança, e quanto valem Divine e Chaos hoje | 400 × 331 |
| **Médio** | O simples, os itens copiados antes, do mais caro ao mais barato, e o próximo ponto da árvore | 400 × 643 |
| **Completo** | O médio, a peça mais fraca com o que procurar e o próximo passo no Atlas | 400 × 769 |

Durante a campanha, o lugar do Atlas mostra o próximo passo da campanha, sem spoiler. É um ou outro, nunca os dois.

| Na tela | De perto, para o celular |
| --- | --- |
| ![Simples](simples-1920.webp) | ![Simples de perto](simples-celular.webp) |
| ![Médio](medio-1920.webp) | ![Médio de perto](medio-celular.webp) |
| ![Completo](completo-1920.webp) | ![Completo de perto](completo-celular.webp) |

## O que o app já sabe

Conferido no código, sem abrir o jogo. **Todos os dados existem. O painel, não.**

| No painel | Hoje no app | O que falta |
| --- | --- | --- |
| Valor e confiança | Cartão do item copiado | Nada |
| Divine e Chaos | O arquivo de preços traz o câmbio, buscado no máximo uma vez por hora | Nenhuma tela mostra o câmbio sozinho. Não há histórico, então não dá para dizer se subiu ou caiu. Com mais de 48 horas, some |
| Copiados antes | Os dez últimos com valor, guardados no PC | A ordem de hoje é a da cópia; por preço é nova |
| Próximo ponto | Já chega à janelinha | Nada |
| Peça mais fraca | Aba O que melhorar | Levar até a janela do jogo. Só aparece com as peças copiadas e já medidas |
| Atlas | Aba Atlas | Levar até a janela do jogo |
| Campanha | Já chega à segunda tela | Nada |

## Para decidir

- **O botão.** F8 é só exemplo: hoje ele mostra e esconde a janelinha.
- **O lugar.** Os contornos de vida, mana, minimapa e centro são aproximados. Falta conferir com o jogo aberto, também o que o jogo põe na esquerda, como o chat e os efeitos ativos.

O painel só mostra, sem nada para clicar, como o cartão de hoje.

## Refazer as fotos

`painel.html` abre com `?simples`, `?medio` ou `?completo` e usa o `../novo/sistema.css`. `node docs/path-of-newbie/visual/painel/fotos.mjs <pasta>` tira as fotos em PNG e avisa se o painel cobre algum contorno. Os símbolos das peças e o desenho do couro são os nossos.
