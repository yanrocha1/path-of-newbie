// Three guides for the proofs, as a strong AI would write them. Every place, person, number and price is
// invented. The items and gems are the ones whose picture is in the repository.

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
  imagem: wiki Riverhold_area_screenshot.jpg | Olhe em volta antes de descer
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

export const MECHANIC_PT = `[pagina] Caos que **anda sozinho**
promessa: Duas gemas, uma ordem certa, e a tela limpa enquanto você anda.
versao: 0.9.9
classe: Lich
assunto: gemas

[aba] A ideia
[destaque] Uma marca, a outra morde
imagem: Contagion | Sempre a primeira
{Contagion} passa de um inimigo para o outro. O que {Essence Drain} deixou nele vai junto.
[sequencia] Como funciona
- Marque um
  O do meio do grupo.
- Morda o mesmo
  Um tiro basta.
- Ande
  Parado, você só perde tempo.
- Olhe para trás
  Sobrou um? Comece por ele.

[aba] Vale a pena?
[comparacao] Três gemas, três trabalhos
colunas: | Contagion | Essence Drain | Despair
- **Faz** | Espalha | Machuca | Enfraquece
- **Quando** | Primeiro | Logo depois | Só nos fortes
- **Custa** | Pouco | Médio | Muito [?]
[faixa] Se o inimigo está sozinho, não espalhe
imagem: pintura atlas
Vá direto na mordida e guarde o resto.

[aba] O que levar
[galeria] Quatro suportes que ajudam
- {Magnified Area II}
  Pega mais gente de uma vez.
- {Chaos Attunement}
  Mais dano do mesmo tipo.
- {Rapid Casting II}
  Menos tempo parado.
- {Prolonged Duration II}
  Fica mais tempo no inimigo.
[destaque] Um bom lugar para treinar
imagem: wiki Sandspit_area_screenshot.jpg | Muita gente, pouco espaço
Procure onde eles chegam juntos. Um de cada vez não ensina nada.
[cuidados] Onde se perde tudo
- Morder antes de marcar.
  Nada se espalha.
- Marcar todo mundo.
  dica: Um por grupo já chega.

[fontes]
- Caderno de testes do Path of Newbie | https://example.com/caos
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
[destaque] O roxo fica para depois
imagem: Amethyst Ring | Vale o preço só mais tarde
Na dúvida, use o azul: aparece cedo, custa pouco e resolve o que mais derruba no começo.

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

[aba] O conjunto
[galeria] O que combina com ele
- {Magus Tiara}
  Mana e resistência.
- {Vile Robe}
  Escudo para aguentar o erro.
- {Adorned Gloves}
  Velocidade nas mãos.
- {Elaborate Sandals}
  Primeiro, a de correr.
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
[feature] The purple one is for later
image: Amethyst Ring | Worth its price only later on
When in doubt, wear the blue one: it shows up early, costs little and solves what kills most at the start.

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

[tab] The set
[gallery] What goes with it
- {Magus Tiara}
  Mana and resistance.
- {Vile Robe}
  A shield to survive a mistake.
- {Adorned Gloves}
  Speed in your hands.
- {Elaborate Sandals}
  First, the one to run.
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

/** A guide from before there were pictures: in its lines, "Imagem:" and "Figura:" only begin words. */
export const OLD_WORDS_PT = `[pagina] Como ler o mapa inventado
promessa: O que cada cor quer dizer.
versao: 0.9.9
Imagem: o mapa abre no centro da tela.
[aba] As cores
Figura: a parte escura é a que falta andar.
[passos] Para ler
- Abra o mapa
  Imagem: o ponto claro é você.
  Depois procure a saída.
- Imagem: se ficar tudo escuro, aperte de novo
- Siga a borda
  Figura: Anel Que Ninguém Tem | Esta frase fica
  imagem: https://example.com/mapa.png | E esta também
[comparacao] Duas cores
Picture: each line is a colour.
- Claro | já andou
- Escuro | falta
[fontes]
- Caderno de testes do Path of Newbie | https://example.com/mapa
`

/** The mistakes of a weak AI when it asks for a picture. */
export const SIGNS_PT = `[pagina] Dois anéis, sem mistério
versao: 0.9.9
classe: Lich
assunto: itens
[imagem: Sapphire Ring | O anel azul]
[aba] Qual usar
[destaque] O azul primeiro
[imagem] Sapphire Ring | Sai cedo
Segura o frio do começo.
[passos] O caminho
- Pegue o azul
- imagem: Sapphire Ring | Assim ele é
- Troque depois
  ![Este é o outro](Amethyst Ring)
[galeria] Os dois
- imagem: Sapphire Ring | O azul
- imagem: Amethyst Ring | O roxo
[comparacao] Ainda na dúvida?
colunas: | Azul | Roxo
- **Preço** | Pouco | Muito [?]
[fontes]
- Caderno de testes do Path of Newbie | https://example.com/dois
`

/** Each of its four lines hides something, and has a picture that waits for it to be opened. */
export const OPENED_PT = `[pagina] Quatro surpresas
versao: 0.9.9
assunto: itens
[passos] Abra uma por vez
- A primeira
  spoiler: sim
  imagem: Sapphire Ring
- A de ||Nome Inventado||
  imagem: ||Amethyst Ring||
[destaque] Uma parte inteira
spoiler: sim
imagem: Solar Amulet
Aqui dentro tem texto.
[galeria] E uma peça
- {Magus Tiara}
  spoiler: sim
[fontes]
- Caderno de testes do Path of Newbie | https://example.com/quatro
`

/** One photo of the wiki in two places. */
export const SAME_TWICE_PT = `[pagina] O mesmo lugar duas vezes
versao: 0.9.9
[destaque] De manhã
imagem: wiki Riverhold_area_screenshot.jpg
Comece por aqui.
[destaque] De noite
imagem: wiki Riverhold_area_screenshot.jpg
Termine aqui.
[fontes]
- Caderno de testes do Path of Newbie | https://example.com/lugar
`
