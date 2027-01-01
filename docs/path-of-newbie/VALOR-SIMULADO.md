# O valor do item num mercado inventado

**Isto não prova o mercado de verdade.** Não há venda confirmada para comparar, então montamos um mercado em teste (`src/shared/poe2/trade/pretend-sales.test.ts`): cada item tem um valor que só o simulador sabe, com vendedores com pressa, encalhados, iscas, preços manipulados, a mesma pessoa repetida, moedas misturadas, poucos anúncios e atributos que não importam. As proporções são invenção nossa. Serve para comparar dois jeitos de fazer a conta e para achar quebras, não para dizer quanto o app acerta no jogo.

Os limites foram escolhidos nas sementes 1 a 20. As tabelas são de sementes que não serviram para escolher: 101 a 120 e, numa segunda conferência, 301 a 320. São mil itens de cada tipo.

Para repetir: `POE2_PRETEND_SEEDS=101-120` e o teste acima. `POE2_PRETEND_MARKET` troca o mercado:

- **comum**, sem dizer nada: dois em cada três vendedores pedem perto do valor justo, e as pessoas querem quase o que o app supõe. Favorece um pouco a conta;
- **`other`**: menos da metade dos anúncios, quase o dobro deles encalhados ou longe do valor, e gostos bem diferentes do que o app supõe;
- **`crowded`**: o comum com cinco vezes mais anúncios. É o do caso real que motivou a mudança, em que os dez mais baratos eram todos piores que o item. Medido em 500 itens de cada tipo, sementes 101 a 110.

O "antes" é a versão da junta da 0.9.0, medida com o mesmo teste e o mesmo mercado.

## Pedir todas as linhas e uma segunda busca: antes → depois

### A prova dos 72 itens

`src/main/poe2/trade-value/price-proof` roda o motor inteiro contra um site de mentira que filtra os anúncios pelo que foi pedido e devolve os mais baratos. O preço justo de cada item foi escrito por quem não mexe na conta. "Abaixo" é menos de 70% do justo.

| Resultado                  | Antes (0.11.1) | Depois |
| -------------------------- | -------------- | ------ |
| **Abaixo, valor fechado**  | 35             | 0      |
| Abaixo, dito "a partir de" | 7              | 1      |
| Acima                      | 3              | 2      |
| Sem resposta               | 6              | 0      |
| Certo                      | 21             | 69     |

A adaga do caso real, comprada por 6 Divine, saía como 1 Chaos com confiança média. Na prova sai agora "a partir de 7 Divine", com confiança baixa. Só com os anúncios reais que foram guardados, sai "a partir de 5 Divine".

Os três que não ficam certos: `charm-golden`, abaixo e dito "a partir de"; `ring-remnants` (181% do justo) e `ring-chaos-damage` (265%), acima, com confiança baixa.

Cada item da prova usa um sorteio de anúncios. Com dez sorteios por item (720 respostas), a cópia detalhada dá 656 certas, 30 acima, 11 "a partir de" baixos, 4 sem resposta e **9 valores fechados abaixo de 70%**, entre 64% e 69% do justo. Na cópia simples são 638, 34, 13, 14 e **11**, e ali `ring-chaos-damage` chega a sair por 15%. A regra de zero vale para o sorteio da prova, não para todos.

### O mercado inventado

Sementes 101 a 105, 2.500 itens por mercado. "Faixa" é um valor fechado.

| Mercado   | Faixa abaixo de 70% | Qualquer valor abaixo de 70% | Diz "a partir de" | Alto      | Diz um preço | Preço abaixo de 70% | Preço acima do dobro |
| --------- | ------------------- | ---------------------------- | ----------------- | --------- | ------------ | ------------------- | -------------------- |
| Comum     | 11% → 8%            | 12% → 15%                    | 3% → 23%          | 39% → 42% | 41% → 33%    | 8% → 5%             | 6% → 5%              |
| Diferente | 8% → 6%             | 9% → 15%                     | 5% → 34%          | 52% → 51% | 14% → 11%    | 3% → 3%             | 3% → 2%              |
| Cheio     | 29% → 18%           | 30% → 23%                    | 2% → 19%          | 22% → 29% | 61% → 47%    | 22% → 14%           | 5% → 5%              |

- O valor fechado e baixo diminui nos três. No comum e no diferente, contando também os "a partir de", mais números saem abaixo de 70%: são pisos, sem preço para anunciar.
- O app diz um preço para anunciar menos vezes.
- A segunda busca aconteceu em 34%, 59% e 24% das cópias.
- **Limites do teste passados:** no diferente, um dos erros da confiança boa dá 17,1% e o limite é 15%; antes desta mudança outro limite dele já era passado. No cheio, algum valor de confiança baixa ainda carrega um preço para anunciar nos dados. A tela e a IA não o mostram, porque `saleOf` só dá preço com confiança média ou boa. O teste que roda na conferência, no mercado comum, passa.

## Depois da conferência na junção

As tabelas abaixo são de antes de três mudanças pequenas: o "a partir de" tem teto de uma vez e meia o começo da faixa dos piores, dois anúncios que não concordam não viram preço, e a busca mais larga não troca mais a linha boa por uma fraca que veio no máximo. Medido de novo nas sementes 101 a 120, no mercado diferente (101 a 110) e no cheio (101 a 105), cada número mudou no máximo dois pontos, para um lado ou para o outro. No mercado comum, quando só vinham dois piores longe um do outro, o "a partir de" passava do dobro em seis de sete itens.

No mercado diferente com as sementes 101 a 110, o teste acusa que a confiança boa passa do dobro em 23% dos casos, e o limite dele é 15%. Já era assim antes destas mudanças. Só 2% dos itens recebem essa confiança ali.

## Só compra na hora: antes → depois

Medido nas sementes 101 a 105, 2.500 itens por mercado, quando o valor passou a contar só quem vende na hora. "Baixo" e "Alto" como na tabela seguinte.

| Mercado   | Baixo     | Alto      | Diz algum valor | Diz um preço | Preço abaixo de 70% | Preço acima do dobro |
| --------- | --------- | --------- | --------------- | ------------ | ------------------- | -------------------- |
| Comum     | 14% → 13% | 34% → 37% | 94% → 93%       | 50% → 47%    | 9% → 9%             | 8% → 8%              |
| Diferente | 14% → 10% | 48% → 50% | 89% → 83%       | 31% → 21%    | 6% → 5%             | 9% → 5%              |
| Cheio     | 34% → 30% | 18% → 21% | 98% → 98%       | 64% → 65%    | 25% → 23%           | 5% → 6%              |

- Sai barato demais menos vezes nos três. Em troca, erra um pouco mais para cima e, onde pouca gente vende na hora, diz preço menos vezes.
- O mercado inventado quase não tem muitas iscas iguais no mesmo item, que foi o caso real. Esse está em `belt-sold-cheap.test.ts`.
- No mercado diferente o teste acusa, antes e depois, um limite passado. Antes era o de preço acima do dobro. Agora é o erro mediano da confiança boa, 71%, com só 1% dos itens nela.

### Dois baratos não derrubam o preço: antes → depois

Mesmas sementes, quando um ou dois anúncios muito abaixo dos outros deixaram de começar a faixa. "Antes" é o "depois" da tabela acima.

| Mercado   | Baixo     | Alto      | Diz algum valor | Diz um preço | Preço abaixo de 70% | Preço acima do dobro |
| --------- | --------- | --------- | --------------- | ------------ | ------------------- | -------------------- |
| Comum     | 13% → 12% | 37% → 39% | 93% → 93%       | 47% → 45%    | 9% → 8%             | 8% → 7%              |
| Diferente | 10% → 9%  | 50% → 52% | 83% → 83%       | 21% → 18%    | 5% → 4%             | 5% → 4%              |
| Cheio     | 30% → 30% | 21% → 22% | 98% → 98%       | 65% → 64%    | 23% → 23%           | 6% → 6%              |

- O que passou a sair alto tem confiança baixa, sem preço para anunciar. O preço que o app manda anunciar erra igual ou menos, para os dois lados.
- No mercado diferente o teste acusa o mesmo limite de antes.

### Poucos baratos com a maioria acima do dobro: antes → depois

Mesmas sementes, quando a confiança passou a ser baixa se metade dos lidos pede mais do dobro do começo (antes, cinco vezes). "Antes" é o "depois" da tabela acima. Baixo, Alto e quantos itens têm algum valor não mudaram.

| Mercado   | Diz um preço | Preço abaixo de 70% | Preço acima do dobro |
| --------- | ------------ | ------------------- | -------------------- |
| Comum     | 45% → 41%    | 8% → 8%             | 7% → 6%              |
| Diferente | 18% → 14%    | 4% → 3%             | 4% → 3%              |
| Cheio     | 64% → 61%    | 23% → 22%           | 6% → 5%              |

- O limite de três vezes também foi medido: diria preço em 44%, 16% e 63%, com os mesmos erros. Ficou o dobro, porque vender barato não tem volta.

## Mostrar menos do que vale: antes → depois

"Baixo" é o valor mostrado (o meio da faixa, ou o número de "a partir de") abaixo de 70% do verdadeiro. "Alto" é acima do dobro. "No máximo" são os itens com duas linhas ou mais perto do máximo.

| Mercado e itens     | Baixo     | Alto      | Diz algum valor |
| ------------------- | --------- | --------- | --------------- |
| 101 a 120, todos    | 23% → 14% | 29% → 36% | 98% → 94%       |
| — nenhuma no máximo | 24% → 20% | 24% → 27% | 99% → 99%       |
| — uma no máximo     | 24% → 13% | 29% → 35% | 98% → 96%       |
| — **no máximo**     | 20% → 7%  | 36% → 50% | 96% → 86%       |
| 301 a 320, todos    | 22% → 14% | 31% → 37% | 98% → 94%       |
| — **no máximo**     | 18% → 7%  | 38% → 50% | 96% → 85%       |
| Diferente, todos    | 21% → 13% | 43% → 49% | 94% → 89%       |
| — **no máximo**     | 18% → 7%  | 47% → 53% | 90% → 76%       |
| Cheio, todos        | 46% → 35% | 11% → 18% | 100% → 98%      |
| — nenhuma no máximo | 47% → 43% | 8% → 9%   | 100% → 100%     |
| — uma no máximo     | 46% → 38% | 10% → 14% | 100% → 99%      |
| — **no máximo**     | 43% → 22% | 15% → 34% | 99% → 94%       |

- Nos itens com linhas no máximo, mostrar barato demais caiu para perto de um terço do que era, e para a metade no mercado cheio.
- **O preço disso é errar mais para cima**: nesses itens, um em cada dois valores passa do dobro no mercado comum. Já era um em cada três. É o que os iguais pedem quando há poucos, e quem tem pouco concorrente pede alto. Contando todos os itens, três em cada quatro desses erros vêm com confiança baixa.
- No mercado cheio ainda sai barato em um de cada três itens. Quando nenhuma linha está no máximo, quase não melhorou: os dez mais baratos continuam sendo o que há de pior entre centenas, e uma leitura só não alcança os outros.
- O app também se cala mais: nos itens no máximo, 14% ficam sem valor (eram 4%).

## Preço para anunciar: antes → depois

O preço rápido, só nos itens em que o app diz um. É o número que a pessoa de fato usa.

| Mercado e itens  | Diz um preço | Abaixo de 70% | Acima do dobro |
| ---------------- | ------------ | ------------- | -------------- |
| 101 a 120, todos | 55% → 49%    | 18% → 9%      | 5% → 8%        |
| — **no máximo**  | 39% → 28%    | 13% → 3%      | 5% → 8%        |
| 301 a 320, todos | 55% → 49%    | 18% → 10%     | 6% → 9%        |
| — **no máximo**  | 39% → 28%    | 12% → 4%      | 5% → 9%        |
| Diferente, todos | 34% → 30%    | 12% → 7%      | 7% → 8%        |
| — **no máximo**  | 20% → 13%    | 6% → 2%       | 5% → 6%        |
| Cheio, todos     | 74% → 64%    | 38% → 24%     | 3% → 5%        |
| — **no máximo**  | 66% → 48%    | 37% → 16%     | 3% → 8%        |

As porcentagens são de todos os itens do grupo, com ou sem preço. No preço para anunciar, a troca vale a pena: os baratos demais caem bem mais do que sobem os caros demais. A maior parte dos valores muito altos fica com confiança baixa, que não dá preço.

## Refinar o preço: antes → depois

Agora procura os iguais ou melhores.

| Mercado e itens  | Baixo     | Baixo, numa faixa fechada | Alto      | Diz "a partir de" |
| ---------------- | --------- | ------------------------- | --------- | ----------------- |
| 101 a 120, todos | 25% → 10% | 25% → 6%                  | 24% → 43% | 0% → 19%          |
| — **no máximo**  | 27% → 7%  | 27% → 5%                  | 29% → 54% | 0% → 16%          |
| 301 a 320, todos | 25% → 10% | 25% → 6%                  | 25% → 44% | 0% → 20%          |
| Diferente, todos | 27% → 10% | 27% → 7%                  | 36% → 55% | 0% → 18%          |
| Cheio, todos     | 42% → 27% | 42% → 14%                 | 9% → 24%  | 0% → 28%          |

**O erro mediano do Refinar o preço piorou:** de 65% para 95% nas sementes 101 a 120. Ele não chega mais perto do valor; ele evita vender barato. Serve para saber o que pedem os iguais, não para acertar o preço.

## Por tipo, sementes 101 a 120: antes → depois

| Tipo     | Baixo     | Alto      | Preço abaixo de 70% | Preço acima do dobro |
| -------- | --------- | --------- | ------------------- | -------------------- |
| Joia     | 33% → 12% | 15% → 28% | 26% → 8%            | 3% → 5%              |
| Anel     | 10% → 4%  | 39% → 48% | 7% → 2%             | 6% → 9%              |
| Amuleto  | 15% → 8%  | 41% → 51% | 10% → 3%            | 8% → 12%             |
| Bota     | 9% → 5%   | 51% → 56% | 6% → 3%             | 10% → 13%            |
| Luva     | 10% → 4%  | 50% → 58% | 6% → 2%             | 9% → 12%             |
| Cinto    | 18% → 12% | 18% → 26% | 19% → 9%            | 5% → 8%              |
| Peitoral | 16% → 11% | 35% → 41% | 11% → 7%            | 6% → 8%              |
| Varinha  | 24% → 16% | 25% → 32% | 19% → 9%            | 5% → 10%             |
| Arco     | 29% → 26% | 19% → 24% | 25% → 21%           | 3% → 5%              |
| Único    | 64% → 38% | 0% → 1%   | 53% → 30%           | 0% → 0%              |

Único e arco continuam saindo baratos demais com frequência.

## Quanto confiar: antes → depois

Do meio da faixa. "Erro mediano" é a distância do valor verdadeiro, para cima ou para baixo: 50% é vez e meia, ou dois terços.

| Mercado e confiança                   | Itens     | Erro mediano | Menos da metade | Mais do dobro |
| ------------------------------------- | --------- | ------------ | --------------- | ------------- |
| 101 a 120, boa                        | 11% → 8%  | 40% → 41%    | 4% → 3%         | 6% → 8%       |
| 101 a 120, média                      | 44% → 40% | 56% → 47%    | 12% → 5%        | 14% → 20%     |
| 101 a 120, baixa                      | 43% → 46% | 164% → 208%  | 10% → 7%        | 52% → 60%     |
| 101 a 120, boa, com Refinar o preço   | 7% → 7%   | 37% → 36%    | 2% → 2%         | 7% → 9%       |
| 101 a 120, média, com Refinar o preço | 48% → 31% | 51% → 47%    | 9% → 2%         | 15% → 26%     |
| 101 a 120, baixa, com Refinar o preço | 45% → 59% | 108% → 180%  | 17% → 6%        | 35% → 58%     |
| 301 a 320, boa                        | 10% → 8%  | 41% → 40%    | 6% → 2%         | 6% → 8%       |
| 301 a 320, média                      | 45% → 41% | 57% → 53%    | 12% → 6%        | 15% → 21%     |
| 301 a 320, baixa                      | 43% → 45% | 166% → 208%  | 8% → 6%         | 55% → 61%     |
| Diferente, boa                        | 2% → 2%   | 58% → 57%    | 7% → 7%         | 14% → 15%     |
| Diferente, média                      | 32% → 29% | 71% → 68%    | 13% → 8%        | 24% → 29%     |
| Diferente, baixa                      | 60% → 59% | 239% → 311%  | 11% → 7%        | 58% → 68%     |

- A nota continua dizendo a verdade: boa erra menos que média, e média muito menos que baixa.
- "Boa" exige 100 ou mais à venda e todos os anúncios lidos quase no mesmo preço. Mesmo assim metade desses valores erra mais de 40%, por isso não se chama "alta".
- Confiança baixa não dá preço para anunciar, e a tela diz para começar mais alto e ir baixando. No simulador ela erra mais para cima do que antes: é um ponto de partida, não um valor.

## Item com uma linha não lida: antes → depois

Mercados 201 a 203, 1.500 itens de dez tipos. Cada item foi medido inteiro e, de novo, com uma linha a mais que o app não conhece.

- **Itens inteiramente entendidos:** nenhum dos 1.500 mudou, e as buscas são as mesmas.
- **Com a linha não lida:** 1.374 dos 1.500 mudaram. Dos outros, 49 já eram piso e 77 não têm valor. Os 1.423 com valor são agora "a partir de" com confiança baixa.
- Antes, 112 desses itens ouviam que não valiam o tempo e 138, todos únicos, ganhavam preço para anunciar como se a linha não existisse. Agora são zero e zero.
- As buscas também são as mesmas: nenhuma a mais por cópia.
- O mercado simulado não tem waystone. Ela é conferida só em `portuguese-waystone.test.ts`.

## Linha rara, varinha e foco: antes → depois

"Antes" é a 0.15.0. Tudo com itens e anúncios inventados.

**Prova grande** (coleções 1, 2 e 3, 1.224 itens): nenhum valor mudou, nem para baixo nem para cima. Em mais seis coleções (4 a 9, 2.448 itens), também nenhum.

| Resultado             | Coleção 1 | Coleção 2 | Coleção 3 |
| --------------------- | --------- | --------- | --------- |
| Abaixo, valor fechado | 2 → 2     | 1 → 1     | 5 → 5     |
| Abaixo, "a partir de" | 3 → 3     | 13 → 13   | 4 → 4     |
| Acima, valor fechado  | 10 → 10   | 11 → 11   | 8 → 8     |
| Acima, "a partir de"  | 7 → 7     | 5 → 5     | 6 → 6     |
| Não sei dizer         | 2 → 2     | 1 → 1     | 1 → 1     |
| Sem resposta          | 4 → 4     | 4 → 4     | 6 → 6     |
| Certo                 | 380 → 380 | 373 → 373 | 378 → 378 |

Ela tem poucos itens destes tipos e quase sempre um igual à venda. Por isso medimos à parte 960 itens de cada tipo no mesmo mercado, tirando da venda só o que a primeira busca acharia: todos, ou todos menos um. O roteiro dessa medida não ficou no repositório.

"Caiu" é mais de 30% abaixo da 0.15 **e** abaixo de 70% do justo. "Antes do conserto" é o commit `c9195a60c`.

| Caíram: antes do conserto → agora     | Com um igual | Sem igual |
| ------------------------------------- | ------------ | --------- |
| Amuleto, +3 num tipo                  | 117 → 0      | 82 → 0    |
| Amuleto, +1 em todas                  | 135 → 0      | 77 → 0    |
| Amuleto com +1 em todas e +3 num tipo | 188 → 0      | 0 → 0     |
| Cinto com splash                      | 116 → 0      | 27 → 0    |
| Varinha com as três                   | 57 → 0       | 0 → 0     |
| Foco                                  | 0 → 0        | 0 → 0     |

- **Nenhum item que tinha valor na 0.15 ficou sem.** Antes do conserto, 74 ficavam sem igual à venda e 233 com um igual.
- O foco dava zero nesta conta, mas caía noutra: tirando da venda o que a busca nova acharia, em vez do que a 0.15 acharia. Hoje a primeira busca dele é a da 0.15, e as duas contas são a mesma.

| Sem igual à venda                     | Sem resposta: 0.15 → agora | Respostas novas: antes do conserto → agora |
| ------------------------------------- | -------------------------- | ------------------------------------------ |
| Amuleto, +3 num tipo                  | 401 → 374                  | 111 → 27                                   |
| Amuleto, +1 em todas                  | 383 → 311                  | 112 → 72                                   |
| Amuleto com +1 em todas e +3 num tipo | 558 → 153                  | 405 → 405                                  |
| Cinto com splash                      | 464 → 369                  | 159 → 95                                   |
| Varinha com as três                   | 45 → 45                    | 0 → 0                                      |
| Foco                                  | 131 → 131                  | 6 → 0                                      |

- **O custo:** menos respostas novas. Quase sempre elas são um piso bem abaixo do justo, dito "a partir de".
- Com um igual que pede caro demais, o valor sai tão alto quanto saía na 0.15, só que "a partir de".
- **Por que a linha rara sozinha só vale quando a busca larga pede o mesmo:** aí a 0.15 não acharia ninguém a mais, então não há valor para cair. Aceitar a larga pedindo até 10% menos deixava 4 quedas em mais de 15 mil respostas.
- **Varinha com 2 a 5 iguais à venda:** a segunda busca ainda pedia as três, com metade da que seria largada, e algumas caíam ou ficavam sem resposta. Agora ela é sempre a busca larga comum. Medido em 982 varinhas, deixando à venda só alguns dos que a primeira busca acharia; "antes" é o commit `4f1f0b54b`:

| Iguais à venda | Varinhas | Caíram: antes → agora | Perderam a resposta: antes → agora | Mesmos números da 0.15, agora |
| -------------- | -------- | --------------------- | ---------------------------------- | ----------------------------- |
| Nenhum         | 982      | 0 → 0                 | 0 → 0                              | 974                           |
| 1              | 982      | 0 → 0                 | 0 → 0                              | 934                           |
| 2              | 982      | 9 → 0                 | 2 → 0                              | 982                           |
| 3              | 982      | 1 → 0                 | 1 → 0                              | 982                           |
| 4              | 981      | 1 → 0                 | 0 → 0                              | 981                           |
| 6              | 977      | 0 → 0                 | 0 → 0                              | 977                           |
| 10             | 885      | 0 → 0                 | 0 → 0                              | 885                           |

- Um piso quase de graça, num item com outra linha forte que ninguém à venda tem, continua sendo "não sei dizer".
