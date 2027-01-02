// Three guides for the proofs, as a strong AI would write them. Everything in them is invented: no
// place, person, number or advice is of the game.

export const CAMPAIGN_PT = `[pagina] Da praia ao portão **sem voltar**
promessa: Você chega ao portão em uma tarde, com o que precisa e sem andar duas vezes pelo mesmo lugar.
versao: 0.9.9
assunto: campanha
imagem: pintura estrada
numeros: 3 trechos | 5 bônus | 2 para pular

[aba] Antes de sair
[destaque] Um anel resolve o começo
imagem: Sapphire Ring | A base que você procura
O frio do primeiro trecho é o que mais derruba gente. Com um {Sapphire Ring} no dedo, ele quase some.
- Não achou nenhum?
  Siga sem ele até o poço e olhe o vendedor de novo.

[aba] O caminho
imagem: pintura atlas
Cinco paradas, nesta ordem. O resto pode esperar.
[passos]
- Siga o rio pela margem esquerda | Nv 2
  Ande até a ponte quebrada e desça a escada.
  ganho: +10 de vida para sempre
- Pegue a pedra da cabana torta | Nv 4 | bonus: Bônus permanente
  Fica logo depois da ponte. Ela abre o lugar de {Magnified Area II}.
- A torre do vento | Nv 5 | pule: Não paga o tempo
  São três andares e o baú costuma vir vazio.
- O poço de moedas | Nv 6
  imagem: wiki Strongbox.png | Procure a tampa de ferro
  Desça pela corda e abra o baú do fundo.
- O guarda do portão | Nv 8
  Quem guarda a saída é ||o Capitão Exemplo||. Bata depois do terceiro golpe. [?]
[lado] Não saia sem
- {Essence Drain} | Nv 4
- {Contagion} | Nv 4
- Botas com velocidade

[aba] Quanto demora
[linha do tempo] Uma tarde, com calma
- Rio e ponte | 15 min
  Sem parar para juntar tudo do chão.
- Cabana e poço | 40 min
  É aqui que se ganha mais. Não corra.
- Portão | 1 h 20
  Com o anel certo, a última luta é curta.
[faixa] Morreu duas vezes no mesmo lugar?
Volte um trecho, suba um nível e tente de novo. Sai mais rápido do que insistir.

[fontes]
- Caderno de testes do Path of Newbie | https://example.com/trilha-inventada
`

export const MECHANIC_PT = `[pagina] As fendas **de papel**
promessa: O que são, quando valem a pena e como sair delas com mais do que entrou.
versao: 0.9.9
assunto: mapas
imagem: wiki Breach.png | Uma fenda inventada, recém-aberta

[aba] A ideia
[destaque] Abriu, o relógio corre
imagem: wiki Breach_map.png | O círculo cresce enquanto você derruba monstros
Cada monstro caído segura a fenda aberta por mais um instante. Parar é fechar.
[sequencia] Como funciona
- Toque na mão
  O círculo começa pequeno.
- Derrube o que sai
  Cada um dá mais tempo.
- Ande com a borda
  Os melhores saem nela.
- Junte tudo no fim
  O que caiu não some.

[aba] Vale a pena?
[comparacao] Três jeitos de usar
colunas: Jeito | Tempo | O que rende
- **Passar reto** | nenhum | Nada, e às vezes é o certo
- **Abrir e correr** | 1 min | Lascas para trocar
- **Abrir com tabuleta** | 3 min | Lascas e um item bom [?]
[faixa] Se o seu dano é de um alvo só, espere
imagem: pintura atlas
Fenda é para quem derruba muitos de uma vez.

[aba] O que levar
[galeria] Quatro coisas que ajudam
- {Essence Drain}
  Espalha sozinho.
- {Contagion}
  Leva o dano de um para o outro.
- {Sapphire Ring}
  O frio vem da borda.
- {Amethyst Ring}
  Para as fendas mais fundas.
[cuidados] Onde se perde tudo
- Correr na frente da borda.
  Ela não acompanha e a fenda fecha.
- Parar para ler os itens.
  dica: Leia depois. Eles ficam no chão.

[fontes]
- Caderno de testes do Path of Newbie | https://example.com/fendas
- Vídeo que não existe | https://example.org/video
`

export const PIECE_PT = `[pagina] Qual anel **usar agora**
promessa: Dois anéis, uma escolha e o ponto certo de parar de gastar.
versao: 0.9.9
classe: Lich
assunto: itens
imagem: Sapphire Ring | Sapphire Ring, a base deste guia

[aba] A escolha
[comparacao] Um ao lado do outro
colunas: | Sapphire Ring | Amethyst Ring
- **Segura** | Frio | Caos
- **Até quando** | Nível 40 | O fim
- **Preço** | 2 punhados | 30 punhados [?]
[destaque] Na dúvida, o azul
imagem: Amethyst Ring | O roxo fica para depois
Ele aparece cedo, custa pouco e resolve o que mais derruba no começo.

[aba] Como melhorar
imagem: pintura forja
Quatro toques, e dá para desistir no terceiro sem perder nada.
[sequencia]
- Comece limpo
  Sem nada escrito no anel.
- Primeiro toque
  Vida ou resistência já serve.
- Olhe e decida
  Veio ruim? Recomece daqui.
- Feche
  Trava o anel. Não dá para voltar.

[aba] O meu
[destaque] O que você mostrou
imagem: anexo img-0000000000aa | A foto que você anexou
Já tem vida e frio. Falta uma linha: gaste só mais um toque.
[cartoes] Quando parar
- Anel de sobreviver
  Vida alta e duas resistências.
  ganho: O melhor para quem morre muito
- Anel de bater
  Velocidade e dano do seu elemento.
  ganho: O melhor no meio do caminho
- Anel de vender
  Uma linha rara sozinha. Venda.

[fontes]
- Caderno de testes do Path of Newbie | https://example.com/aneis
`

export const PIECE_EN = `[page] Which ring **to wear now**
about: Two rings, one choice, and the right moment to stop spending.
version: 0.9.9
class: Lich
subject: items
image: Sapphire Ring | Sapphire Ring, the base of this guide

[tab] The choice
[compare] Side by side
columns: | Sapphire Ring | Amethyst Ring
- **Holds** | Cold | Chaos
- **Until** | Level 40 | The end
- **Price** | 2 handfuls | 30 handfuls [?]
[feature] When in doubt, the blue one
image: Amethyst Ring | The purple one is for later
It shows up early, costs little and solves what kills most at the start.

[tab] Making it better
image: painting forge
Four touches, and you can give up at the third without losing anything.
[sequence]
- Start clean
  Nothing written on the ring.
- First touch
  Life or a resistance will do.
- Look and decide
  Bad one? Start again from here.
- Close it
  It locks the ring. There is no way back.

[tab] Yours
[feature] What you showed
image: attached img-0000000000aa | The photo you attached
It already has life and cold. One line is missing: spend one more touch only.
[cards] When to stop
- The ring to survive
  High life and two resistances.
  gain: Best if you die a lot
- The ring to hit
  Speed and damage of your element.
  gain: Best halfway there
- The ring to sell
  One rare line alone. Sell it.

[sources]
- The Path of Newbie test notebook | https://example.com/rings
`

/** As a small AI writes: no parts, no pictures, only the simple path. */
export const CHEAP_PT = `[pagina] Frascos em dois minutos
promessa: O que cada linha faz e qual trocar primeiro.
assunto: itens
[passos] O que fazer
- Olhe a cor
  Vermelho é vida, azul é mana.
- Troque o de vida primeiro
  Um {Sapphire Ring} ajuda enquanto isso.
[itens] O que procurar
- {Sapphire Ring}
  Serve até o fim do começo.
- {Essence Drain}
  Gasta pouco.
[cuidados] Não faça
- Guardar frasco velho.
[fontes]
- Caderno de testes do Path of Newbie | https://example.com/frascos
`
