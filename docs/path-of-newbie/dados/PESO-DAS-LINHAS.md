# Peso das linhas de cada peça

Diz quanto cada linha pesa no preço, por tipo de peça. O app usa isso por `lineImportance` (`src/shared/poe2/trade/line-importance.ts`). É uma ordem para escolher o que procurar: **nunca vira preço**.

## De onde vem

- **Que linha vem em que peça, faixas, grupo e conjunto:** do Path of Building que vem no app, por `config/scripts/poe2/generate-line-importance.mjs`. Rode de novo quando ele for atualizado.
- **O peso:** dos [preços vistos](PRECOS-VISTOS.md), do que a linha faz em jogo e de buscas em páginas abertas. Dessas páginas só foi lido o resumo da busca, porque a rede daqui não abre as páginas.
- **Certeza:** _alta_ = visto em anúncios; _média_ = o efeito em jogo é claro e as páginas concordam; _baixa_ = suposição, e por isso o peso é alto.

Tablet, waystone e relíquia não têm modificadores no Path of Building: só há a lista de palavras do site, sem faixas nem em qual das três cada linha vem.

**A chance de vir não serve.** Lá ela só é 1 ou 0. E 0 não quer dizer que não existe: o caos plano da adaga real tem chance 0 em tudo, porque só vem quando outra linha é transformada nele. O gerador para com erro se um dia houver uma chance de verdade.

## Como ler

| Peso        | O que é                              |
| ----------- | ------------------------------------ |
| 4,5 ou mais | Pode mudar o preço sozinha (`alone`) |
| 1 a 4,4     | Só vale junto de outras (`beside`)   |
| Menos de 1  | Não paga (`never`)                   |

- O peso cai com o valor, em relação ao melhor que a peça pode ter. No melhor degrau, conta inteiro.
- **Degrau 1 não aumenta o peso por si.** Ele só serve quando o valor não é conhecido.
- **Especial** (nunca largar): linha que o app não conhece (peso 6), linha de conjunto especial sem julgamento próprio (4,5) e linha que nesta peça só vem de um conjunto especial e pesa 3 ou mais. O peso dela nunca cai abaixo de três quartos.
- **Fracturada:** 10% a mais, só em linha que já pesa 3 ou mais, porque quem fabrica parte dela. Certeza baixa. Numa linha fraca não muda nada.
- Conjuntos: sangue (sempre fracturada), abismo, árvore da Gênese, runas de influência, convertida e liga.

## Armas de ataque

Adaga, garra, espadas, machados, maças, lança, mangual, bordão, arco, besta, talismã e armadilha.

| Linha                                                               | Peso          | Vale com                             | Motivo                                                               | Certeza                         |
| ------------------------------------------------------------------- | ------------- | ------------------------------------ | -------------------------------------------------------------------- | ------------------------------- |
| Nível de todas as habilidades de ataque                             | 6             | velocidade, crítico, gatilho         | Serve a todo ataque. Sozinha numa adaga, 3 chaos                     | alta                            |
| Nível de corpo a corpo, projétil ou armadilha                       | 5,5           | velocidade, dano                     | O mesmo, para um grupo. Lança: os dois primeiros                     | média                           |
| Trigger Engulf In Darkness (adaga)                                  | 6,5, especial | +2 de ataque, velocidade, caos plano | Alimenta quem joga de caos com adaga. De 3 chaos vai a 1 a 35 divine | alta                            |
| Trigger Impaling Blade, Toxic Pustule                               | 0,8           | nada                                 | Com +2 e velocidade, o mesmo preço de sem elas                       | alta                            |
| Outros gatilhos e linhas de sangue                                  | 4,5, especial | depende                              | Sem preço visto                                                      | baixa                           |
| Dano de caos plano                                                  | 5, especial   | Engulf, +2, velocidade               | Só vem por conversão. As adagas com ela pedem de 6 a 35 divine       | alta na adaga, média nas outras |
| Velocidade de ataque                                                | 4             | nível, dano                          | Mais golpes e mais efeitos ao acertar, além do dano por segundo      | alta                            |
| Dano físico em %                                                    | 4             | físico plano, velocidade             | Faz o dano físico por segundo, que é a régua da arma física          | alta                            |
| Físico plano                                                        | 3             | físico em %                          | Idem. Médio, quase não muda uma adaga de caos                        | alta                            |
| Fogo, gelo ou raio plano                                            | 2,5           | outro elemento, dano elemental       | Vale pela soma. Na adaga de caos, quase nada                         | alta na adaga, média nas outras |
| Chance e dano crítico                                               | 3             | os dois juntos, velocidade           | Um sem o outro rende pouco                                           | média                           |
| Dano como extra, dano elemental com ataques                         | 3             | dano da arma                         | Multiplica o que a arma já tem                                       | média                           |
| Projétil ou flecha a mais (arco), virote a mais (besta)             | 4             | velocidade, dano                     | Mais acertos por disparo                                             | média                           |
| Granada: uso ou projétil a mais (besta)                             | 3             | nível de projétil                    | Só para quem joga de granada                                         | baixa                           |
| Fúria, cargas, fissuras, tremor, gritos, formas, sombras, escuridão | 2,5           | nível e dano                         | Cada uma serve a um jeito de jogar                                   | baixa                           |
| Quebra de armadura, glória                                          | 1,2           | nada certo                           | Uso estreito                                                         | baixa                           |
| Roubo de vida ou mana                                               | 0,8           | nada                                 | Conforto                                                             | média                           |
| Precisão                                                            | 0,4           | nada                                 | Quase não muda o preço                                               | alta na adaga                   |
| Vida ou mana por abate, luz, atordoamento, requisitos               | 0,2           | nada                                 | Não pagam                                                            | alta para abate                 |

## Varinha, cajado, foco e cetro

| Peça                  | Linha                                                    | Peso    | Vale com                | Motivo                                 | Certeza                        |
| --------------------- | -------------------------------------------------------- | ------- | ----------------------- | -------------------------------------- | ------------------------------ |
| Varinha, cajado, foco | Nível de todas as magias                                 | 6       | conjuração              | Foco com +1 e conjuração: 5 a 15 chaos | alta no foco, média nas outras |
| Varinha, cajado       | Nível de magias de um elemento                           | 5,5     | dano extra, conjuração  | Serve a um elemento só                 | média                          |
| Todas                 | Velocidade de conjuração                                 | 4       | nível                   | Segunda linha que faz saltar           | alta no foco                   |
| Todas                 | Mais dano de magia; dano como extra                      | 4       | nível                   | Multiplica tudo                        | média                          |
| Todas                 | Crítico de magia; infusão ou projétil a mais             | 3       | nível, conjuração       | Para parte das magias                  | média                          |
| Varinha, cajado       | Maldição, definhar, exposição                            | 2,5     | nível                   | Uso estreito                           | baixa                          |
| Foco                  | Escudo de energia                                        | 3       | nível                   | Só escudo e resistência: 1 a 5 exalted | alta                           |
| Cetro                 | Spirit em %                                              | 6       | nível de lacaios        | É por isso que se usa cetro            | média                          |
| Cetro                 | Nível de lacaios                                         | 6       | Spirit, vida de lacaios | Serve a todo lacaio                    | média                          |
| Cetro                 | Aliados: dano, velocidade, crítico                       | 2,5 a 3 | Spirit                  | Lacaios e quem joga em grupo           | média                          |
| Cetro                 | Vida por segundo e precisão de aliados, área de presença | 1,2     | nada                    | Pouco efeito                           | baixa                          |

Visto em anúncios: a varinha com o nível alto e só uma das outras duas (dano, conjuração) fica no mínimo; com as duas, pede de 3 a 30 vezes mais. Entre focos parecidos, os de mais de 130 de escudo pedem o dobro dos de até 100.

## Armaduras

O que faz o preço é o **total da peça com a qualidade igualada**, que a busca já pede à parte. As linhas de defesa só contam para formar esse total.

| Peça            | Linha                                        | Peso           | Vale com            | Motivo                                                      | Certeza                          |
| --------------- | -------------------------------------------- | -------------- | ------------------- | ----------------------------------------------------------- | -------------------------------- |
| Todas           | Escudo de energia, armadura ou evasão        | 2 a 3          | uma com a outra     | Peito com 800 de escudo: 15 a 35 chaos; 1100: 60 divine     | alta no escudo, média nas outras |
| Todas           | Vida                                         | 3              | defesa, resistência | Serve a quase todos                                         | média                            |
| Todas           | Resistências                                 | 2,5            | defesa, vida        | Ajudam; sozinhas não pagam                                  | alta                             |
| Bota            | Velocidade de movimento                      | 6              | total de defesa     | Com 25% quase não passa de 3 chaos; com 30% chega a divines | alta                             |
| Peito           | Spirit                                       | 5              | total de defesa     | Mais auras e lacaios                                        | média                            |
| Capacete        | Nível de lacaios                             | 5              | total de defesa     | Todo lacaio                                                 | média                            |
| Luva            | Velocidade de ataque                         | 4              | total de defesa     | 127 de escudo com 15%: 9 chaos                              | alta                             |
| Luva            | Nível de corpo a corpo                       | 5              | velocidade          | Todo golpe de perto                                         | média                            |
| Luva, capacete  | Crítico                                      | 2,5            | velocidade, defesa  | Para quem joga de crítico                                   | baixa                            |
| Escudo, broquel | Resistência máxima                           | 4 (5 se todas) | defesa              | Vale para todo dano daquele tipo                            | média                            |
| Escudo, broquel | Bloqueio                                     | 2              | defesa              | Só para quem bloqueia                                       | baixa                            |
| Força           | Armadura vale contra elementos               | 1,5            | armadura alta       | Depende do total                                            | baixa                            |
| Destreza        | Desvio pela evasão                           | 1,5            | evasão alta         | Depende do total                                            | baixa                            |
| Inteligência    | Recarga do escudo                            | 1,5            | escudo alto         | Depende do total                                            | baixa                            |
| Todas           | Espinhos, limiar de atordoamento, requisitos | 0,2            | nada                | Não pagam                                                   | alta para os dois primeiros      |
| Todas           | Duração reduzida, regeneração baixa          | 0,5 a 0,8      | nada                | Não pagam                                                   | alta                             |

## Anel, amuleto, cinto e aljava

| Peça               | Linha                                                      | Peso          | Vale com            | Motivo                                             | Certeza                          |
| ------------------ | ---------------------------------------------------------- | ------------- | ------------------- | -------------------------------------------------- | -------------------------------- |
| Amuleto            | +1 em todas as habilidades                                 | 6,5, especial | escudo em %, Spirit | Puxa sozinha: a partir de 3 divine                 | alta                             |
| Amuleto            | Nível de um tipo de habilidade                             | 5             | Spirit, escudo      | +3 em magias: 15 a 20 chaos                        | alta em magias, média nas outras |
| Amuleto            | Spirit                                                     | 5             | nível de habilidade | Sem nível, 49 de Spirit com escudo: 1 chaos        | alta                             |
| Amuleto            | Escudo em %                                                | 3             | nível, Spirit       | Idem                                               | alta                             |
| Amuleto            | Vida em %                                                  | 4             | nível               | Para quem joga de vida                             | média                            |
| Anel e amuleto     | Remnants com mais efeito                                   | 5, especial   | dano de caos        | O mesmo anel vai de 1 exalted a 7 a 10 chaos       | alta no anel                     |
| Anel               | Dano de um elemento ou caos em %                           | 1,2           | Remnants            | Quase no máximo e com duas resistências: 1 exalted | alta                             |
| Anel e amuleto     | Raridade de itens                                          | 3             | resistência, vida   | Quem caça itens troca poder por ela                | média                            |
| Anel e amuleto     | Conjuração                                                 | 3             | nível, dano         | Magias                                             | média                            |
| Anel, luva, aljava | Dano plano para ataques                                    | 2,5           | velocidade, crítico | Ataques rápidos                                    | média                            |
| Cinto              | Bônus de um dos anéis, espaço de amuleto de charme, Legacy | 5,5, especial | vida, resistência   | O frasco de sangue que dá essas é o mais caro      | média                            |
| Cinto              | Cargas de frasco por segundo                               | 2,5           | vida, resistência   | Conforto em chefe                                  | baixa                            |
| Cinto              | Outras de frasco e de charme                               | 0,6 a 1       | nada                | Pouco efeito                                       | média                            |
| Aljava             | Nível de projétil                                          | 5             | velocidade, crítico | Todo arco                                          | média                            |
| Aljava             | Flecha a mais                                              | 4             | velocidade          | Mais acertos                                       | média                            |
| Aljava             | Velocidade; dano com arco                                  | 3             | crítico             | Todo arco                                          | média                            |
| Todas              | Atributos, mana, regeneração de mana                       | 1 a 1,5       | nada                | Enchem um buraco da build                          | média                            |

**Linhas raras, que seguram o valor por baixo:** no amuleto, +1 ou mais em todas as habilidades e +3 ou mais num tipo; no cinto, Melee Splash para lacaios. O piso vem dos anúncios do dia (`rare-line.ts`), nunca daqui.

## Joias, frascos e amuletos de charme

| Peça           | Linha                                                    | Peso  | Vale com                       | Motivo                                           | Certeza |
| -------------- | -------------------------------------------------------- | ----- | ------------------------------ | ------------------------------------------------ | ------- |
| Joia           | Escudo máximo em %                                       | 4     | dano de Herald, velocidade     | As duas primeiras: 1 divine; as três: mais de 30 | alta    |
| Joia           | Dano de Herald                                           | 3     | escudo, velocidade             | Idem                                             | alta    |
| Joia           | Velocidade, crítico                                      | 3     | dano do mesmo tipo             | O par certo faz o preço                          | média   |
| Joia           | Defesa do peito, dano extra (Heart of the Well)          | 4     | uma com a outra                | O par: 5 a 15 divine contra 0,6 a 1              | alta    |
| Joia           | Resistência máxima; tamanho do raio; efeito das passivas | 3 a 4 | linhas do mesmo jeito de jogar | Difícil de ter em outro lugar                    | média   |
| Joia           | Área, recarga, efeito de maldição e de males             | 3     | dano do mesmo tipo             | Jogos específicos                                | baixa   |
| Joia           | Dano comum em %, lacaios                                 | 2,5   | velocidade, crítico            | Comum, mas completa um par                       | média   |
| Joia           | Atordoamento, empurrão, frasco, totem, luz               | 0,6   | nada                           | Uso estreito                                     | baixa   |
| Frasco         | Quantidade, velocidade, instantâneo, cargas              | 2     | uma com a outra                | Troca-se fácil                                   | média   |
| Charme         | Duração, cargas                                          | 2     | uma com a outra                | Idem                                             | baixa   |
| Frasco, charme | O resto                                                  | 1,2   | nada                           | Pouco efeito                                     | baixa   |

Vara de pesca: tudo pesa 4. Quase não há, e o app não sabe.

## Tablet, waystone e relíquia

| Peça     | Linha                                                                                                           | Peso          | Vale com             | Motivo                                             | Certeza                         |
| -------- | --------------------------------------------------------------------------------------------------------------- | ------------- | -------------------- | -------------------------------------------------- | ------------------------------- |
| Tablet   | Modificador aleatório a mais no mapa                                                                            | 6             | monstros raros       | Aumenta todo o resto                               | média                           |
| Tablet   | Quatro abismos a mais; três fendas a mais; Remnant a mais; rolar favores outra vez; raro ao estabilizar a fenda | 6             | monstros raros       | A linha procurada de cada mecânica                 | média                           |
| Tablet   | Monstros raros, tamanho dos grupos, quantidade, presságios, moeda profanada, Simulacrum                         | 4             | a da mecânica        | Mais coisas para cair                              | média                           |
| Tablet   | Raridade, monstros mágicos, eficácia                                                                            | 3             | as de cima           | Idem, menos                                        | média                           |
| Tablet   | Alcance de explosivo, névoa, custo de tributo, terreno                                                          | 0,4           | nada                 | Conforto                                           | baixa                           |
| Waystone | O que faz o mapa dar mais                                                                                       | 3 a 4         | os números de cima   | O resto só deixa mais difícil                      | média                           |
| Waystone | Monstros mais fortes, maldições em quem joga                                                                    | 0,2           | nada                 | Ninguém paga por dificuldade                       | média                           |
| Relíquia | Resistência de Honra, e a máxima dela                                                                           | 5             | Honra máxima         | Todas as páginas põem em primeiro. Sem preço visto | média no efeito, baixa no preço |
| Relíquia | Honra máxima                                                                                                    | 4             | resistência de Honra | Idem                                               | baixa no preço                  |
| Relíquia | Velocidade, relíquias e chaves, aflição                                                                         | 3             | Honra                | Quem repete a prova                                | baixa                           |
| Relíquia | Dano de monstros e chefes, água sagrada                                                                         | 2,5           | Honra                | Ajuda a terminar                                   | baixa                           |
| As três  | Linha da lista sem julgamento                                                                                   | 4,5, especial | —                    | Não sabemos                                        | baixa                           |

## Linhas de conjuntos especiais que pagam pouco

Duração reduzida de veneno e fogo, espinhos, atordoamento, aparar, glória, área de presença, regeneração parado ou andando, roubo de vida ou mana, mana ao bloquear, requisitos: 0,8. Certeza alta só para as parecidas com as vistas em anúncios; nas outras, baixa. **São as primeiras a rever** se um item com uma delas sair barato demais.

## O que falta saber

- **Tablet:** os pesos vêm do efeito, não de preço. As linhas de chance de o mapa ter algo (santuários, essências, caixas-fortes, espíritos, exilados, círculo) não têm julgamento, e o app diz isso em vez de adivinhar. As melhores linhas serão medidas no site.
- Só há preço visto para adaga, peças de escudo de energia, amuleto, anel, foco e joia. O resto é estudo do efeito.
- O salto por combinação não cabe no peso de uma linha. A coluna "Vale com" diz quais juntar, e quem monta a busca é que usa.
- As linhas de sangue que dizem "Grants Skill:" não chegam aqui: hoje `copied-lines.ts` as deixa de fora, porque se parecem com a habilidade da base.
