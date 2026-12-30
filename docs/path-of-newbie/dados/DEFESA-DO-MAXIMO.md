# Quanto a peça tem do máximo

O app mostra quanto a defesa de um peito, capacete, luva ou bota é do máximo que uma peça daquele tipo pode ter. Isso não depende dos anúncios achados.

## O máximo

`node config/scripts/poe2/generate-defence-ceiling.mjs` lê as bases, as linhas e as runas do Path of Building que vem no app e escreve `src/shared/poe2/trade/defence-ceiling.json`. A conta é: (base + pontos planos) × (1 + por cento das linhas e das runas) × (1 + qualidade), com qualidade 20, os três melhores prefixos e runas de 20%, duas no peito e uma nas outras. Linha dupla ocupa um prefixo só.

| Escudo de energia   | Estudo | Pelos dados |
| ------------------- | ------ | ----------- |
| Peito               | 1041   | 1041        |
| Capacete            | 572    | 572         |
| Luva                | 358    | 358         |
| Bota com velocidade | 378    | 378         |
| Bota sem velocidade | -      | 450         |
| Peito com Spirit    | -      | 801         |

**Onde bate:** os quatro números do estudo saíram iguais. A conta do total, refeita com as linhas dos anúncios guardados, fica a até 1% do total mostrado em 139 de 139 peitos, 94 de 94 capacetes, 75 de 75 luvas e 82 de 84 botas.

**Onde não bate:** duas botas, com erro de até 6,7%. Para armadura, evasão e mistas não há anúncio guardado, então o máximo é só a conta: ninguém conferiu com peças reais.

**O que fica de fora:** encaixe a mais, peça santificada e corrupção não entram no máximo, e por isso podem passar de 100%. Encaixe vazio deixa a porcentagem menor do que a peça pode chegar. Peça com a runa que dá as três defesas não recebe a frase.

## Perto do máximo, quanto pedem

São preços pedidos, os mais baratos de cada busca, em escudo de energia puro. Cada limite é a menor porcentagem em que nove em dez pedem aquilo nos dias da escolha. A prova é em outros dias.

| Peça     | A partir de | Pedem ao menos | Escolhido em | Lá       | Provado em | Lá       |
| -------- | ----------- | -------------- | ------------ | -------- | ---------- | -------- |
| Peito    | 82%         | 1 Divine       | 28 e 29      | 83 de 83 | 25 e 27    | 6 de 6   |
| Peito    | 93%         | 10 Divine      | 25, 27 e 28  | 20 de 21 | 29         | 36 de 36 |
| Capacete | 75%         | 1 Divine       | 28 e 29      | 53 de 55 | 25 e 27    | 4 de 6   |
| Capacete | 81%         | 2 Divine       | 25, 27 e 28  | 33 de 35 | 29         | 10 de 10 |
| Luva     | 65%         | 1 Divine       | 28 e 29      | 25 de 25 | 25 e 27    | 4 de 4   |
| Bota     | 75%         | 1 Divine       | 28 e 29      | 41 de 42 | 25 e 27    | 7 de 7   |
| Bota     | 78%         | 2 Divine       | 25, 27 e 28  | 30 de 31 | 29         | 9 de 9   |

O estudo dizia 80, 76, 66 e 74 para 1 Divine: ficou perto em todas. A bota é só com 30 de velocidade ou mais.

**O que é menos certo:** a luva. Escolhendo nos dias 25 e 27, o limite sairia 54%, e nos outros dias só 25 de 33 pediriam 1 Divine. O capacete tem a prova mais fraca para 1 Divine, 4 de 6. O segundo degrau foi escolhido depois de olhar as duas metades mais de uma vez, então a prova dele vale menos do que parece.

O app só age quando o fim da faixa fechada fica abaixo de 70% do que pedem.

## O que muda

Cada anúncio real virou o item copiado, com uma busca que trouxe os dez mais baratos do tipo. "Baixa" é menos de 70% do que o próprio anúncio pedia.

| A busca trouxe             | Dias    | Baixas fechadas antes | Agora | Outras fechadas antes | Agora |
| -------------------------- | ------- | --------------------- | ----- | --------------------- | ----- |
| qualquer escudo            | 25 e 27 | 142                   | 119   | 39                    | 39    |
| qualquer escudo            | 28 e 29 | 169                   | 13    | 48                    | 48    |
| de 80% do escudo para cima | 25 e 27 | 99                    | 88    | 81                    | 81    |
| de 80% do escudo para cima | 28 e 29 | 169                   | 44    | 48                    | 48    |
| de 96% do escudo para cima | 25 e 27 | 28                    | 28    | 149                   | 149   |
| de 96% do escudo para cima | 28 e 29 | 55                    | 55    | 159                   | 159   |

Os dias 28 e 29 ajudaram a escolher os limites; os dias 25 e 27 têm poucas peças perto do máximo. Se a busca já vem apertada, isto não muda nada.

Nas três coleções da prova grande, 1.224 itens inventados, nenhum resultado mudou: nem melhorou, nem piorou. As 8 baixas fechadas de antes continuam, porque nenhuma é peça de escudo de energia perto do máximo.

Para refazer as tabelas dos anúncios: `node config/scripts/poe2/defence-share.mjs`.
