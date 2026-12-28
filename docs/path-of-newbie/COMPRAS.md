# O que melhorar: a lista de compras

## O que a pessoa ganha

Ela diz quanto tem, e a IA monta a ordem do que comprar: uma peça por lugar, a melhor que cabe no valor e que o personagem usa. A lista fica na aba O que melhorar, na build dela, e continua em outro dia e em outra conversa. Quem compra é sempre a pessoa.

![Lista](visual/telas/melhorar-lista-1440.webp)

## Como funciona

1. **Plano** (`plan_shopping`), sem o site: peça, faixa de nível, exigências, preço máximo, porquê e o que fazer com a antiga.
2. **Bloco de nível:** as trocas são a cada uns 15 níveis, nas fases da build. A pessoa muda o intervalo dizendo na conversa. Fora do bloco, a IA só insiste se faltar resistência ou atributo.
3. **Peça livre** (`pick_piece`): medida antes e depois no Path of Building, com o link que abre só ela. É recusada se não couber no dinheiro, for de nível acima ou derrubar uma resistência.
4. **Conjunto** (`choose_set`): as peças que só juntas fecham resistências, atributos e Spirit.
5. **Comprei ou Já vendeu**, na aba ou na conversa: o app refaz a conta das outras e diz numa linha o que mudou.

Os limites do site estão em `REGRAS.md`.

## A conta do conjunto

Fica em `src/shared/poe2/shopping/gear-set.ts`, com testes. Não é palpite da IA.

- Fecha as três resistências com 5 pontos de folga, os atributos, o Spirit e o dinheiro. O que as peças livres do plano podem custar fica reservado.
- Entre as que fecham, prefere mais substitutas, mesmo um pouco mais fraca. Até três vão ao Path of Building, que tem a última palavra.
- Só começa se cada peça tiver pelo menos três opções. A ordem é da mais rara para a mais fácil; em empate, anel e cinto por último.
- Se não fecha, a saída vem da mais barata para a mais cara: runa em armadura com espaço livre e do nível da pessoa; dividir entre as peças ainda não compradas; por último, trocar uma já paga, com o prejuízo dito e a decisão dela.
- A peça antiga fica no corpo até a conta mostrar que a troca não derruba as resistências.

## Onde está

- Lista, blocos e conta: `src/shared/poe2/shopping`.
- Guardar e recontar: `src/main/poe2/shopping` (`poe2-shopping.json`, na pasta da build).
- Ferramentas da IA: `src/main/poe2/build-tools/shopping-*.ts`.
- O que foi achado no site: `src/main/poe2/trade-tools/trade-market.ts`, só na memória.
- Tela: `src/renderer/src/poe2/screens/ShopScreen.tsx` e `src/renderer/src/poe2/shopping`.

## Falta provar

- Com o site de verdade, em 25/12: três lugares com dez segundos entre todos os pedidos do conjunto levam cerca de um minuto, fora o tempo da IA, e cada lugar a mais leva vinte segundos. A leitura que junta itens de buscas diferentes funciona, a conta de 28 anúncios bateu com o motor e cada link abriu só a peça certa. Fora do conjunto, o app espera cinco segundos entre as buscas, mais o que o site pedir. Falta ver um anúncio vendido.
- Com uma IA de verdade: um conjunto de quatro ou cinco peças. A escolha tem 25 segundos e confere até duas vezes; se as peças seguirem vendendo, ela entrega o melhor conjunto já achado, com os links, e diz quais peças não deu tempo de ver de novo no site.
