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

## Buscar melhorias, sem IA

O botão no alto da aba acha até cinco passos com o motor (`src/main/poe2/improve`), para quem não usa IA. Nada sai para a internet.

- **Quebrado** (`shared/poe2/improve/broken-steps.ts`): atributo, Spirit, resistência elemental abaixo do teto, lugar vazio. Na campanha vale a mesma regra do exame da build: resistência só entra abaixo de zero, e nunca quando a conta já traz o desconto do fim da campanha. No máximo dois lugares vazios por vez, para sobrar vaga ao que é de graça. O que uma recompensa da campanha pode cobrir não vira passo: diz para conferir no jogo.
- **Os bônus da campanha da pessoa** entram na conta quando o app sabe que ela pegou (lidos do jogo, marcados na Leveling ou achados em Igualar ao jogo) e, nos atos que já passaram, quando são iguais para todos. Cada um entra uma vez, também quando o arquivo da build já os traz. Bônus com escolha só entra com a escolha marcada. O que o app não sabe não conta como pego: se cobre a falta toda, a tela só pede para conferir no jogo; se cobre parte, ela diz "faltam de 46 a 116" e manda desligar e buscar só o que falta no melhor caso.
- **O que se pede é o de hoje:** as gemas da build entram no maior nível que o nível da pessoa permite, e as que ela ainda não pode usar não pedem nada. O app não lê o nível das gemas que ela tem.
- **Aparece aos poucos:** primeiro o que está quebrado e o ponto livre, assim que o motor abre a pessoa; depois onde conseguir cada coisa, o que é de graça e as peças. Enquanto isso a tela diz que ainda procura.
- **Sem briga:** o atributo de uma skill que a lista manda desligar não vira passo; só o que outra gema ou peça ainda pede.
- **Os passos pequenos** são medidos na build, não na pessoa: a tabela diz "Na build", nunca "Hoje".
- **De graça:** o próximo ponto da build, quando a pessoa tem um sobrando, e o plano de passos pequenos, que começa pela qualidade das gemas. Passo que devolve ponto diz quantos e que isso custa ouro, e vem depois dos que só usam ponto livre. O plano mexe na build; por isso fica de fora quando a pessoa está mais de cinco níveis abaixo dela.
- **Peças** (`piece-steps.ts`): o peso muda com o lugar. Dano vale inteiro na arma e metade na armadura; defesa vale inteira na armadura e um quarto na arma. Sem dano calculado, a arma fica de fora e só a defesa conta.
- **A busca** pede tudo o que a peça de hoje segura (resistência, atributo e Spirit) e mais o que falta. Assim nenhuma peça achada quebra a build. O passo de resistência começa pela mais baixa, pede também as outras que cabem na mesma peça, e o título só diz as que a busca pede. Muito abaixo do nível da build, a peça emprestada dela não entra na conta.
- **Sem peças da pessoa** os números são da build seguida, e a tela diz isso em uma linha.
- **Guardado** em `poe2-improve.json`, na pasta de cada build. Aceitar um passo não joga a resposta fora; outra peça ou outra build, sim.
