// Pages for the proofs. Everything in them is invented: no place, person or number is of the game.

export const TRAIL_PT = `[pagina] A trilha **inventada**
promessa: O que fazer em cada trecho e o que deixar para trás, para chegar ao fim sem voltar.
versao: 0.9.9
classe: Lich
assunto: campanha
numeros: 3 trechos | 7 bônus | 4 para pular

[aba] Trecho 1
[passos] Da praia ao portão
- Siga o rio pela margem esquerda | Nv 2
  Ande até a ponte quebrada e desça a escada. A saída fica no fim do corredor úmido.
  ganho: +10 de vida para sempre
  dica: Com o primeiro frasco cheio dá para passar correndo.
- Pegue a pedra da cabana torta | Nv 4 | bonus: Bônus permanente
  A cabana fica logo depois da ponte, do lado de fora do muro.
  ganho: 1 suporte à escolha. {Magnified Area II} serve bem aqui.
- A torre do vento | Nv 5 | pule: Não paga o tempo
  São três andares e o baú costuma vir vazio.
- Troque o anel antes do portão | Nv 7
  onde: No vendedor da primeira vila, na aba de joias.
  Um {Sapphire Ring} já segura o frio do próximo trecho.
- O guarda do portão | Nv 8
  Quem guarda a saída é ||o Capitão Exemplo||. Ande em volta e bata depois do terceiro golpe.
  dica: O golpe largo dele não alcança as colunas. [?]
[lado] Não saia sem
- {Essence Drain} | Nv 4
  A habilidade que leva você até o trecho 3.
- {Contagion} | Nv 4
  Use antes, para espalhar o dano.
- {Sapphire Ring}
  Só até o portão.
- Botas com velocidade
  Qualquer uma com 10% já muda o ritmo.
[cuidados] Atenção
- Não venda a pedra da cabana. Ela não volta.

[aba] Trecho 2
resumo: O trecho mais curto. Quase tudo aqui pode ficar para depois.
[passos]
- Atravesse o pomar seco | Nv 12
  Vá sempre para o norte. As trilhas de terra clara dão no poço.
- O poço de moedas | Nv 13 | bonus: Bônus permanente
  Desça e fale com a pessoa do balde.
  ganho: +5 de {Spirit} para sempre
- As três estátuas | Nv 14 | pule: Volte no fim
  Pedem um item que só aparece no trecho 3.
- Suba a escada dos sinos | Nv 16
  Toque o sino do meio e espere a porta abrir.
[lado] Não saia sem
- {Despair} | Nv 14
- {Rapid Casting II}

[aba] Trecho 3
spoiler: sim
[passos]
- A ponte de vidro | Nv 22 | bonus: Bônus permanente
  Cruze sem parar.
- O salão final | Nv 25
  Aqui a trilha acaba.

[fontes]
- Caderno de testes do Path of Newbie | https://example.com/trilha-inventada
- Vídeo que não existe | https://example.org/video
`

export const TRAIL_EN = `[page] The made-up **trail**
about: What to do on each stretch and what to leave behind, so you reach the end without going back.
version: 0.9.9
class: Lich
subject: campaign
numbers: 3 stretches | 7 bonuses | 4 to skip

[tab] Stretch 1
[steps] From the beach to the gate
- Follow the river on its left bank | Lv 2
  Walk to the broken bridge and take the stairs down. The way out is at the end of the damp hall.
  gain: +10 life for good
  hint: With the first flask full you can run through.
- Take the stone from the crooked hut | Lv 4 | bonus: Permanent bonus
  The hut is right after the bridge, outside the wall.
  gain: 1 support of your choice. {Magnified Area II} does well here.
- The tower of wind | Lv 5 | skip: Not worth the time
  Three floors, and the chest is often empty.
- Change your ring before the gate | Lv 7
  where: At the vendor of the first village, under jewellery.
  A {Sapphire Ring} already holds the cold of the next stretch.
- The guard of the gate | Lv 8
  The way out is kept by ||Captain Example||. Walk around and hit after the third blow.
  hint: The wide blow does not reach the columns. [?]
[aside] Do not leave without
- {Essence Drain} | Lv 4
  The skill that takes you to stretch 3.
- {Contagion} | Lv 4
  Use it first, to spread the damage.
- {Sapphire Ring}
  Only up to the gate.
- Boots with speed
  Any with 10% already changes the pace.
[care] Watch out
- Do not sell the stone from the hut. It does not come back.

[tab] Stretch 2
[steps]
- Cross the dry orchard | Lv 12
  Always go north.

[tab] Stretch 3
spoiler: yes
[steps]
- The glass bridge | Lv 22

[sources]
- The Path of Newbie test notebook | https://example.com/made-up-trail
`

export const BENCH_PT = `[pagina] A bancada **de mentira**
promessa: Como transformar um anel comum em um que vale usar, gastando pouco.
versao: 0.9.9
assunto: criação de itens
classe: Chronomancer
numeros: 4 toques | 2 jeitos

[itens] O que separar
- {Sapphire Ring}
  A base. Pegue uma de nível alto.
- {Amethyst Ring}
  Serve no lugar, se faltar a outra.
- Pó brilhante de mentira
  Três punhados bastam. [?]

[sequencia] A ordem dos toques
- Comece limpo
  Sem nada escrito no anel.
- Primeiro toque
  Vem uma linha ao acaso. Vida ou resistência já serve.
- Olhe e decida
  Se veio ruim, recomece daqui. É a hora barata de desistir.
- Feche
  O último toque trava o anel. Não dá para voltar.

[cartoes] Três resultados que valem
- Anel de sobreviver
  Vida alta e duas resistências.
  ganho: O melhor para quem morre muito
- Anel de bater
  Velocidade e dano do seu elemento.
  ganho: O melhor no meio do caminho
- Anel de vender
  Uma linha rara sozinha. Não use, venda.

[comparacao] Qual jeito escolher
colunas: Jeito | Custo | Quando
- **Devagar** | 6 punhados | Você tem um anel só
- **De monte** | 40 punhados | Você achou dez bases
- **Comprar pronto** | varia [?] | Já passou do meio

[cuidados] Onde se perde tudo
- Toque duas vezes sem olhar.
  O segundo apaga o primeiro.
- Guardar o pó para depois.
  dica: Ele vale mais usado cedo.

[fontes]
- Caderno de testes do Path of Newbie | https://example.com/bancada
`

/** The first of two parts, cut in the middle of a word as it comes. */
export const HALF_TRAIL_PT = TRAIL_PT.slice(0, TRAIL_PT.indexOf('A torre do vento') + 9)
