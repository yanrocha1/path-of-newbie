**ATENÇÃO, SPOILERS:** este relatório tem nomes de áreas, chefes e missões da campanha inteira. É para quem constrói o app, não para quem vai jogar.

# 190. A campanha ato por ato

Pesquisa de 25/12/2026, para o jogo 1.0. Dados para o app: `docs/path-of-newbie/campanha.json`. Nenhum código foi mudado.

## O principal

1. **A campanha 1.0 dá 24 pontos de passiva de conjunto de armas (4 por ato), +100 de Spirit, +10% de resistência a frio, raio e fogo, +20 de vida, +5% de vida, +5% de mana, 1 vaga de charm e 7 escolhas.** Mais 4 pontos de ascensão. A soma bate entre os guias e a árvore do motor do app.
2. **Nada se perde de vez.** Dá para voltar pelo ponto de viagem e pegar depois.
3. **As escolhas podem ser trocadas.** Desde a 1.0, a tela de Habilidades Passivas mostra os bônus da campanha e deixa refazer as de múltipla escolha. Guias da 0.5 que dizem "é definitivo" estão velhos.
4. **O app consegue saber em que ato a pessoa está**: o Client.txt escreve o código e o nível de cada área, igual em qualquer idioma. Hoje o app não lê essa linha.
5. **Visitar a área não prova que pegou a recompensa.** Até sabermos se o jogo registra isso, o app precisa perguntar.
6. **O arquivo de recompensas do Path of Building (`QuestRewards.lua`), lido numa instalação dele, é da campanha antiga**, com Interlúdios. Usar os nós da árvore 1.0 do motor do app.

Como ler: **[confirmado]** = duas fontes ou mais. **[uma fonte só]** = tratar com cuidado. O número do nó é o do Path of Building.

---

## 1. Recompensas permanentes

"Pontos" são sempre +2 pontos de passiva de conjunto de armas. Eles não têm nó próprio na árvore. Vários prêmios vêm como item: **é preciso clicar com o botão direito para valer**, e muita gente esquece na bolsa.

### Ato 1 (4 pontos, +30 Spirit, +10% frio, +20 vida)

| Área (nível)         | De onde vem                                                      | O que dá                | Nó      | Situação     |
| -------------------- | ---------------------------------------------------------------- | ----------------------- | ------- | ------------ |
| Clearfell (2)        | Beira of the Rotten Pack                                         | +10% resistência a frio | 34570   | [confirmado] |
| Hunting Grounds (10) | The Crowbell                                                     | Pontos                  | não tem | [confirmado] |
| Freythorn (11)       | Altares de ritual e The King in the Mists; usar a Gembloom Skull | +30 Spirit              | 46213   | [confirmado] |
| Ogham Farmlands (12) | Achar Una's Lute e entregar a Una                                | Pontos                  | não tem | [confirmado] |
| Ogham Manor (15)     | Candlemass, the Living Rite                                      | +20 de vida             | 17386   | [confirmado] |

### Ato 2 (4 pontos, +10% raio, 1 vaga de charm)

| Área (nível)              | De onde vem                                                                      | O que dá                           | Nó      | Situação     |
| ------------------------- | -------------------------------------------------------------------------------- | ---------------------------------- | ------- | ------------ |
| Keth (21)                 | Kabala, Constrictor Queen                                                        | Pontos                             | não tem | [confirmado] |
| Valley of the Titans (21) | Altar com duas relíquias: Kabala (cai em Keth) e Sun Clan (cai em The Bone Pits) | +1 vaga de charm **e uma escolha** | 22820   | [confirmado] |
| Deshar (28)               | Final Letter, entregue a Shambrin                                                | Pontos                             | não tem | [confirmado] |
| The Spires of Deshar (30) | Santuário Sisters of Garukhan                                                    | +10% resistência a raio            | 49308   | [confirmado] |

As relíquias caem de inimigos comuns, ao acaso. É a recompensa que mais toma tempo no ato.

### Ato 3 (4 pontos, +30 Spirit, +10% fogo)

| Área (nível)               | De onde vem                                                                     | O que dá                | Nó      | Situação     |
| -------------------------- | ------------------------------------------------------------------------------- | ----------------------- | ------- | ------------ |
| Jungle Ruins (34)          | Mighty Silverfist                                                               | Pontos                  | não tem | [confirmado] |
| The Venom Crypts (35)      | Corpse-snake Venom, entregue a Servi                                            | **Uma escolha**         | 52660   | [confirmado] |
| Jiquani's Machinarium (37) | Blackjaw, the Remnant; precisa de um Small Soul Core a mais                     | +10% resistência a fogo | 49123   | [confirmado] |
| The Azak Bog (40)          | Ignagduk, the Bog Witch; usar a Gemrot Skull                                    | +30 Spirit              | 14354   | [confirmado] |
| Aggorat (44)               | Sacrificial Heart (cai em Utzaal ou Aggorat) no altar, com a Sacrificial Dagger | Pontos                  | não tem | [confirmado] |

The Azak Bog é um beco que sai de The Matlan Waterways: fácil de passar sem ver.

### Ato 4 (4 pontos, +5% mana, 5 escolhas)

| Área (nível)                | De onde vem                                                  | O que dá           | Nó      | Situação     |
| --------------------------- | ------------------------------------------------------------ | ------------------ | ------- | ------------ |
| Journey's End (47)          | Captain Hartlin, libertar Freya, Omniphobia, falar com Tujen | Pontos             | não tem | [confirmado] |
| Eye of Hinekora (46)        | Prestar respeito em Navali's Rest                            | +5% de mana máxima | 9654    | [confirmado] |
| Whakapanu Island (46)       | Great White One; levar a Shark Fin a Kaimana                 | **Uma escolha**    | 61963   | [confirmado] |
| Abandoned Prison (46)       | Estátua Goddess of Justice, com a chave da capela            | **Uma escolha**    | 64768   | [confirmado] |
| Halls of the Dead (47)      | Teste de Tawhoa                                              | **Uma escolha**    | 30762   | [confirmado] |
| Halls of the Dead (47)      | Teste de Tasalio                                             | **Uma escolha**    | 61559   | [confirmado] |
| Halls of the Dead (47)      | Teste de Ngamahu                                             | **Uma escolha**    | 7855    | [confirmado] |
| Trial of the Ancestors (51) | Yama the White, em Halls of the Dead, e depois a prova       | Pontos             | não tem | [confirmado] |

O mapa do jogo marca Yama e a prova com os mesmos pontos. O app deve contar uma vez só.

### Ato 5 (4 pontos, +40 Spirit, +5% vida)

| Área (nível)         | De onde vem                                        | O que dá           | Nó      | Situação     |
| -------------------- | -------------------------------------------------- | ------------------ | ------- | ------------ |
| The Cisterns (55)    | Limpar os ninhos da Waterwheel e voltar a Elwynian | +5% de vida máxima | 48343   | [confirmado] |
| The Grand Arena (56) | Thrax; entregar Veronica a Cedrus ou Elwynian      | Pontos             | não tem | [confirmado] |
| Blighted Crypt (58)  | Blighted Revulsion; usar a Gemcrust Skull          | +40 Spirit         | 55625   | [confirmado] |
| Den of Pleasure (59) | Armando, the Showman                               | Pontos             | não tem | [confirmado] |

A história nunca manda ir à Blighted Crypt, que sai de The Hallowed Tombs. É o maior Spirit da campanha e o mais fácil de perder de vista.

### Ato 6 (4 pontos)

| Área (nível)             | De onde vem                                                 | O que dá | Nó      | Situação                              |
| ------------------------ | ----------------------------------------------------------- | -------- | ------- | ------------------------------------- |
| Oriana's Dream (63)      | Oriana, the Fractured; o livro pode demorar uns 30 segundos | Pontos   | não tem | [confirmado]                          |
| The Ziggurat Refuge (65) | Falar com Doryani depois de The Beast                       | Pontos   | não tem | Pontos [confirmado]; lugar em disputa |

Quatro fontes dizem Doryani. Output Lag e MetaBot dizem que o livro cai de The Beast. Texto seguro para o app: "confira a bolsa e fale com Doryani".

### As sete escolhas

A coluna "costuma servir para" é **sugestão minha**, a partir do efeito. Precisa do olhar do Aguiar.

| Onde             | Opção (número no PoB)                                                                                             | Costuma servir para                                         |
| ---------------- | ----------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Ato 2, relíquias | 30% mais cargas de charm (59392)                                                                                  | Quase todos                                                 |
|                  | 30% mais duração do charm (53229)                                                                                 | Quem usa charm com efeito que vale alongar                  |
| Ato 3, veneno    | 25% de limiar de atordoamento (51539)                                                                             | Corpo a corpo, quem é interrompido                          |
|                  | 30% de limiar de efeitos elementais (1322)                                                                        | Quem é congelado ou eletrizado com frequência               |
|                  | 25% de regeneração de mana (23584)                                                                                | Conjurador sem mana                                         |
| Ato 4, Kaimana   | 30% mais armadura, evasão e escudo (53541)                                                                        | Quem junta muito de um tipo só                              |
|                  | 15% da armadura vale contra elementos, deflexão igual a 12% da evasão, recarga do escudo começa 12% antes (28333) | Muita armadura, ou defesa misturada; medir as duas no motor |
| Ato 4, estátua   | Frasco de vida recupera 30% mais (37114)                                                                          | Quase todos                                                 |
|                  | Frasco de mana recupera 30% mais (57480)                                                                          | Quem vive de mana ou não usa vida                           |
| Ato 4, Tawhoa    | +5 Destreza (27836) ou +5% raio (24890)                                                                           | Resistência; atributo só se faltar para gema ou peça        |
| Ato 4, Tasalio   | +5 Inteligência (29191) ou +5% frio (37405)                                                                       | Igual                                                       |
| Ato 4, Ngamahu   | +5 Força (28411) ou +5% fogo (47471)                                                                              | Igual                                                       |

A vaga de charm vem junto com a primeira escolha, seja qual for a opção. A do altar e a da estátua também podem ser trocadas no próprio lugar.

### Provações de Ascendência

| Pontos | Onde                                                         | O que precisa                                                   | Se falhar     | Situação     |
| ------ | ------------------------------------------------------------ | --------------------------------------------------------------- | ------------- | ------------ |
| 1 e 2  | Trial of the Sekhemas, Ato 2 (nível 22), 1 andar             | Balbala's Barya, de Balbala em Traitor's Passage                | A chave volta | [confirmado] |
| 3 e 4  | Trial of Chaos, Ato 3 (nível 38), 4 salas                    | Chimeral Inscribed Ultimatum, de Xyclucian em Chimeral Wetlands | A chave volta | [confirmado] |
| 5 e 6  | Sekhemas com 3 andares ou Chaos com 10 salas                 | Barya nível 60+ ou Ultimatum nível 65+                          | Perde a chave | [confirmado] |
| 7 e 8  | Sekhemas com 4 andares e Zarokh, ou The Trialmaster no Chaos | Barya nível 75+ ou Ultimatum 65+ com três fragmentos            | Perde a chave | [confirmado] |

- Na primeira prova, o que acaba é a **Honra**, não a vida. Na 1.0, dano no Ward também tira Honra.
- Quem fizer a prova do Ato 3 sem ter feito a do Ato 2 ganha os pontos 1 e 2, não os 3 e 4.
- O MetaBot diverge: dá só 1 e 2 para a prova de 4 salas e pede Ultimatum 75+. A wiki registra que o nível baixou de 75 para 65.

### Gemas brutas e outros itens garantidos

Base: tabela de missões do poe2db, comparada com o PoExile.

| Ato | O que vem                                                                                                                                              |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | 2 gemas de habilidade nível 1 no começo e 1 de nível 5 (The Trail of Corruption); 4 ou mais de suporte; charm de resistência à escolha; runa à escolha |
| 2   | Habilidade nível 5 (Earning Passage) e 7 (The Trail of Corruption); 3 de suporte; 1 de Spirit na primeira vitória sobre Rattlecage                     |
| 3   | Habilidade nível 11 e Artificer's Orb (The Molten Vault); outro Artificer's Orb com o veneno; charm; Lesser Jeweller's Orb em Sandswept Marsh          |
| 4   | Habilidade nível 12 (várias ilhas) e 13 (Dark Mists); anel de resistência e amuleto à escolha; Lesser Jeweller's Orb em Kedge Bay [uma fonte só]       |
| 5   | Habilidade nível 14 (The Blighted)                                                                                                                     |

Níveis das gemas de Spirit que caem com a caveira: 4 no Ato 1 e 10 no Ato 3 [uma fonte só].

### Quem destrava vendedor ou bancada

| Ato | O que destrava                                                                  | Como                                                                                | Situação       |
| --- | ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | -------------- |
| 1   | Bancada de desmontar itens                                                      | Devolver os Smithing Tools a Renly                                                  | [confirmado]   |
| 1   | Identificar de graça, devolver pontos por ouro, transformar gema usada em bruta | Libertar The Hooded One                                                             | [confirmado]   |
| 2   | Vendedora de apostas                                                            | Libertar Risu em Mawdun Mine                                                        | [confirmado]   |
| 2   | Criação com ossos (desecration)                                                 | Lightless Passage até The Well of Souls                                             | [uma fonte só] |
| 3   | Bancada que junta três itens em um                                              | Mektul, em The Molten Vault (uns 4 minutos de prazo), e entregar o martelo a Oswald | [confirmado]   |
| 4   | Câmbio de moedas e esconderijo                                                  | Ange, em Kingsmarch                                                                 | [uma fonte só] |

### No endgame (não é campanha)

Vêm de encontros de Expedition nos mapas. [confirmado]

| Item          | O que dá                                 | Nó      |
| ------------- | ---------------------------------------- | ------- |
| Olroth's Boon | +1 ponto de conjunto de armas (total 25) | não tem |
| Vorana's Boon | +5% em fogo, frio e raio                 | 44745   |
| Uhtred's Boon | +10 Spirit                               | 7753    |
| Medved's Boon | +5% de vida e de mana                    | 57906   |

### Não contar

- **Sulphite Potion** (+10% raio, Ato 4): aparece nos dados e num guia, mas a wiki a marca como fora do jogo e não há nó na árvore.
- **Livro com +5% de resistência a caos** e **peixe com +1 ponto**, no Ato 5: só o MetaBot cita.
- **Qualquer recompensa de Interlúdio**: eles saíram na 1.0.

---

## 2. Ato por ato: números e conselhos

| Ato   | Nível das áreas | Entrar com | Sair com | Perda de resistência | Meta nas três resistências                            |
| ----- | --------------- | ---------- | -------- | -------------------- | ----------------------------------------------------- |
| 1     | 1 a 15          | 1          | 14 a 16  | 0                    | Nenhuma; guardar o que aparecer                       |
| 2     | 16 a 31         | 14 a 16    | 30 a 32  | −10%                 | Nada negativo; mirar 30%                              |
| 3     | 33 a 45         | 30 a 32    | 44 a 46  | −20%                 | 50% antes do último chefe                             |
| 4     | 46 a 53         | 44 a 46    | 52 a 54  | −30%                 | 50% a 60%                                             |
| 5     | 54 a 60         | 52 a 54    | 59 a 61  | −40%, e −50% no fim  | 60% ou mais; raio e fogo perto de 75% no último chefe |
| 6     | 61 a 64         | 59 a 61    | 64 a 65  | −50%                 | 75% se der                                            |
| Mapas | 65+             | 65         |          | −60%                 | 75%                                                   |

- **A perda segue o nível da área, não o da pessoa.** Degraus: 16, 33, 45, 54, 60 e 65. O degrau exato em 45 é de uma fonte só; os valores por ato são [confirmado]. Caos não sofre perda.
- **As metas são uma média dos guias**, que não concordam entre si. Output Lag pede 75% já antes do Ato 5; outro guia de Lich pede 50% nos Atos 3 e 4 e 65% no fim.
- Para ter 75% nos mapas é preciso somar 135%, ou 125% em peças depois dos 10% fixos da campanha.

### Frascos, botas e anéis

| Nível | Frasco novo  | Vida / mana |
| ----- | ------------ | ----------- |
| 4     | Medium       | 90 / 70     |
| 10    | Greater      | 150 / 90    |
| 16    | Grand        | 260 / 110   |
| 23    | Giant        | 340 / 165   |
| 30    | Colossal     | 450 / 165   |
| 40    | Gargantuan   | 710 / 185   |
| 50    | Transcendent | 840 / 285   |
| 60    | Ultimate     | 920 / 310   |

- Trocas que mais pesam: níveis 10, 16 e 40.
- Velocidade máxima nas botas pelo nível do item: 10% no 1, 15% no 16, 20% no 33, 25% no 46, 30% no 65, 35% no 82.
- Anéis de resistência: fogo no nível 8, frio no 12, raio no 16, caos no 20.

### Quando olhar o vendedor

O estoque muda a cada nível da pessoa. As visitas que valem são perto dos níveis **5, 10, 16, 30 a 33 e 46**, quando chegam armas-base novas ou um degrau de botas ou frascos. Fora disso, só se faltar algo.

### Conselhos por ato

**Ato 1**

1. Pôr a melhor gema bruta sempre na habilidade principal.
2. Trocar a arma a cada poucos níveis: na campanha, ela pesa mais que o resto.
3. Bota com velocidade vale mais que bota com defesa.
4. Fazer os cinco desvios permanentes na ida.
5. Guardar anéis de resistência para o Ato 2.

**Ato 2**

1. Fazer a primeira ascensão assim que a chave aparecer; se estiver difícil, subir um ou dois níveis e voltar.
2. Trocar arma e frascos por volta do 16.
3. A segunda metade do ato é onde muita gente fica para trás: rever arma e resistência antes de Deshar.
4. Não sair sem a vaga de charm.

**Ato 3**

1. Comprar bota de 20% por volta do 33.
2. Não passar reto por The Azak Bog.
3. Fazer o ritual de Aggorat antes de The Black Chambers.
4. Chegar ao último chefe com 50% de resistência.
5. Fazer a segunda ascensão.

**Ato 4**

1. As ilhas podem ser feitas em outra ordem: começar pela que combina com a resistência que se tem.
2. Usar os três testes para cobrir a menor resistência.
3. Trocar arma e bota por volta do 46.
4. Trocar o frasco no 50.

**Ato 5**

1. Entrar na Blighted Crypt por conta própria: são 40 de Spirit.
2. Rever as resistências no nível 60 da área, quando a perda sobe.
3. Priorizar raio, depois fogo, para o último chefe.
4. Trocar o frasco no 60.

**Ato 6**

1. Escolher a ordem dos três sonhos pela resistência mais alta.
2. Esperar o livro de Oriana cair.
3. Guardar ouro e peças com resistência: os mapas tiram mais 10%.

**Em todos:** matar grupos azuis que estão no caminho e deixar inimigos brancos isolados; rever as resistências depois de cada chefe de ato; olhar a bolsa antes de mudar de ato.

### O que quem corre faz e um novato não deve copiar

- Chegar aos chefes no nível mínimo (28 no fim do Ato 2, 41 no do 3, 48 no do 4, 58 no do 6).
- Pular The Molten Vault e gemas opcionais.
- Reiniciar áreas até sair um mapa bom.
- Manter uma segunda arma só para se deslocar mais rápido.
- Guardar todas as moedas para uma única arma no nível 16.
- Correr pelo meio dos grupos: apanhar correndo causa atordoamento pesado.

---

## 3. O que muda por build e a IA teria de montar

Caminhos relativos a o projeto, versão `b99d5eb05`.

| A IA precisa dizer                | De onde sai hoje                                                                      | O que falta                                                             |
| --------------------------------- | ------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Quais gemas em cada faixa         | Arquivo da build por fases: `src/shared/poe2/build/phases.ts` e `planner-plan.ts`     | Quando o guia só tem a fase final, montar as anteriores                 |
| O que muda de uma fase para outra | `src/shared/poe2/live/phase-change.ts` já diz gemas, peças e pontos que entram e saem | Ligar a mudança ao ato                                                  |
| Nível de cada gema bruta          | `src/shared/poe2/build/gem-levels.json`                                               | Nada; a tabela foi conferida e está no JSON                             |
| Momento de cada suporte           | Famílias I, II e III em `gem-levels.json`; `Tier` em `Data/Gems.lua` do motor         | **O nível em que cada degrau começa a cair não está em nenhum arquivo** |
| Quantos suportes cabem            | Fixo: começa com 2; Jeweller's Orb Lesser, Greater e Perfect abrem o 3º, o 4º e o 5º  | Dizer em qual habilidade gastar                                         |
| Quando trocar a arma              | Nível exigido em `Data/Bases/*.lua` do motor                                          | Escolher as trocas que importam                                         |
| O que procurar na peça            | `Data/ModItem.lua` do motor, com o nível de cada degrau                               | Uma ordem de prioridade por peça e faixa                                |
| Se a troca melhora                | Motor do Path of Building, pela ferramenta `try_changes`                              | Usar a perda certa do ato                                               |
| Pontos da árvore em cada nível    | Fases, ou `new_build`                                                                 | Juntar com os pontos da campanha                                        |
| Spirit em cada momento            | 0, 30, 60 e 100 pelas recompensas                                                     | Conferir se as auras da build cabem em cada passo                       |

**Gema por nível da pessoa:** 1 no 1, 2 no 3, 3 no 6, 4 no 10, 5 no 14, 6 no 18, 7 no 22, 8 no 26, 9 no 31, 10 no 36, 11 no 41, 12 no 46, 13 no 52, 14 no 58, 15 no 64.

**Divisão que proponho:** as recompensas, os frascos, as metas e as perdas vêm do JSON e nunca são escritos pela IA. A IA escreve só o que depende da build: gemas, suportes, arma, peças, ordem dos pontos e qual opção escolher. Assim ela não inventa nome de chefe nem número.

### Três pontos do app para rever

1. **Perda de resistência só tem 0 ou 60** (`src/main/poe2/build-tools/new-build.ts`, linha 65). Uma build no Ato 3 deveria usar 20. A tabela de sete degraus está no JSON.
2. **Teto de 24 pontos** (`src/shared/poe2/live/level-points.ts`). Com Olroth's Boon são 25, então um personagem completo pode passar do limite por um ponto.
3. **`campaign-rewards.json` não tem a vida** (nós 17386, 48343 e 57906) **nem três das escolhas** (52660, 61963 e 64768).

---

## 4. Como o app saberia o ato e o que já foi pego

### O ato: dá para saber sozinho

O jogo escreve uma linha a cada área gerada:

`Generating level <nível> area "<código>" with seed <número>`

| Código                | Significa                             |
| --------------------- | ------------------------------------- |
| `G1_` a `G6_`         | O número é o ato                      |
| `G1_town` e parecidos | Cidade do ato                         |
| `G2_13` e `Sanctum_`  | Trial of the Sekhemas                 |
| `G3_10`               | Trial of Chaos                        |
| `G_Endgame_Town`      | **Campanha terminada**                |
| `Map`                 | Mapas                                 |
| `Hideout`             | Esconderijo; sempre nível 65, ignorar |
| `Abyss_`              | Área lateral; ignorar para o ato      |

- **O código é igual em qualquer idioma**; o nome da área, não. Usar o código.
- **Usar o nível da linha, não o da tabela.** Em áreas dos Atos 2 e 4 o nível gerado sai maior.
- A mesma linha se repete quando a pessoa volta à área: não contar como visita nova.
- Quem volta a um ato antigo não regrediu. Guardar o **ato mais alto** e mostrar à parte onde ela está agora.
- As linhas não dizem de qual personagem são. Quem tem dois personagens precisa da separação que o app já faz pelas linhas de nível.
- `src/main/poe2/live/log-lines.ts` ainda não lê essa linha. `FIRST_AT_THE_END = 70` (`campaign-end.ts`) poderia dar lugar à primeira vez em `G_Endgame_Town`.

### O que já pegou: três estados

1. **Ainda não foi**: nunca entrou na área.
2. **Passou por lá, confirmar**: entrou e saiu. O app pergunta uma vez, na cidade: "Pegou o +30 de Spirit?".
3. **Tem**: a pessoa confirmou, ou o jogo registrou.

### Uma prova melhor, a conferir

O app já lê as linhas de ponto de passiva, e cada recompensa com nó tem um nome interno que começa com `QuestFlagReward`. **Se o jogo escrever esses nomes no arquivo, o app sabe sozinho**, inclusive a escolha feita. Não conferi, porque só pude ler linhas de área e nível.

O teste é procurar `QuestFlagReward` no Client.txt. Se aparecer, há também um risco: essas linhas entrariam hoje na conta de pontos gastos na árvore, porque `passive-points.ts` conhece esses nomes e `said-count.ts` só separa os de ascensão.

### Os 24 pontos: agora têm sinal

Eles não têm nó na árvore, mas o jogo escreve, a cada recompensa, `You have received 2 Weapon Set Passive Skill Points.` e logo `You have received 2 Passive Skill Points.`. O app junta a primeira com a área em que o personagem estava (`src/main/poe2/live/point-rewards.ts`):

- **Na área do chefe ou do altar que larga o prêmio:** é aquela recompensa.
- **Livro guardado de outro lugar:** se a pessoa passou por outra área de recompensa desde o último livro usado, o livro pode ser de lá. Aí nenhuma é marcada até a conta fechar: duas chegadas para duas possíveis marcam as duas. Quem pulou um chefe perde só a marca seguinte, não as outras.
- **Na cidade, no esconderijo ou onde alguém só entrega:** só marca quando, das áreas de recompensa por onde aquele personagem passou, sobra uma única possível. Duas chegadas para duas possíveis marcam as duas.
- **Registro sem o começo do personagem, ou apagado e começado de novo:** nada pode ser descartado, então só vale o lugar.
- **Chegou logo antes de o jogo mostrar outro personagem:** não é de ninguém.
- **Só em inglês.** Em outro idioma, a pessoa marca como antes. O +1 do endgame também: ninguém viu a linha dele.

`Achivement stored: FRAct1Complete` e `FRAscend1` (com essa grafia) são da conta. Valem só na primeira vez, para quem está jogando naquele momento e no lugar certo: o ato em que ele está, ou a área da prova.

### Sem e com spoilers

No JSON, `semSpoiler` traz só o bônus. Área, chefe e modo de pegar ficam dentro de `spoiler`. Com spoilers desligados, o aviso seria: "Ato 5: ainda falta +40 de Spirit". Ele diz que falta algo sem dizer onde.

---

## 5. O que dois guias feitos à mão têm e o app não

Lidos: duas páginas de guia, uma de Lich e uma de assassina, que não estão neste repositório.

| O que há nos guias                                             | No app                                  |
| -------------------------------------------------------------- | --------------------------------------- |
| Etapas por ato com lista de tarefas e progresso                | Não tem                                 |
| Gemas por etapa com o porquê, marcadas como nova, mudou ou sai | Tem a mudança entre fases, sem o porquê |
| "Quando trocar a arma e onde usar Jeweller's Orb"              | Não tem                                 |
| O que procurar em cada peça, por faixa                         | Parcial, nas compras                    |
| Meta de resistência por ato                                    | Só a final                              |
| Quanto Spirit há e o que cabe em cada momento                  | Não tem                                 |
| Atributos necessários por faixa                                | Parcial                                 |
| Frascos e charms por faixa, charm por perigo                   | Não tem                                 |
| **Como jogar**: o que apertar em grupos e em chefes            | Não tem                                 |
| Plano de troca de build com custo em ouro e ordem dos pontos   | Parcial                                 |
| "Morrendo?" e "Sem dano?" em lista curta                       | Parcial, na revisão e no aviso de morte |
| Glossário                                                      | Não tem                                 |
| Spoiler desligado mostra ato e bônus                           | Só em volta do Atlas                    |

Dois pontos para copiar primeiro: **a etapa com lista de tarefas** e **como jogar a build**. O arquivo `data.js` da Assassina já tem quase o formato que a IA teria de preencher: metas, gemas com motivo, armas com nível, frascos, charms e árvore por etapa.

---

## 6. Começo do endgame

1. Depois de The Beast, abrir o mapa do Ato 6 e viajar para The Ziggurat Refuge.
2. Falar com Doryani: livro com os 2 últimos pontos e começo da missão Legacy of the Precursors.
3. Receber a primeira Waystone e fazer o primeiro mapa.
4. **Antes de subir de nível de mapa, voltar as resistências a 75%**: a perda agora é de 60%.
5. Voltar às recompensas da campanha que faltaram.
6. Ir à torre mais próxima e seguir a missão, que começa a dar pontos do Atlas.
7. Subir um nível de mapa por vez, trocando três Waystones iguais por uma melhor quando faltar.
8. Fazer a terceira ascensão quando tiver a chave certa.
9. Pegar os quatro bônus de Expedition quando aparecerem.

Morrer em mapa custa cerca de 10% da experiência do nível. Para um novato, é melhor ficar num nível de mapa confortável do que subir morrendo.

---

## 7. O que ficou sem confirmar

- De onde sai o último livro do Ato 6: Doryani ou The Beast.
- Se o Client.txt registra as recompensas (`QuestFlagReward`).
- **A troca das escolhas**: vem de uma publicação oficial do jogo que só vi no resultado da busca. Não sei se custa ouro nem se vale para as sete.
- O degrau de perda no nível 45.
- Em que nível cada degrau de suporte começa a cair.
- O nível das gemas de Spirit que caem no Ato 1 e no Ato 3.
- O que cada opção serve, por tipo de build: é sugestão minha.
- As fontes são guias e dados do jogo. Nada foi testado jogando.

## 8. Perguntas para o Aguiar

1. O último livro do Ato 6 veio de Doryani ou caiu de The Beast?
2. Trocar uma escolha na tela de passivas custa alguma coisa? Vale para todas?
3. A tabela das sete escolhas está boa? Kaom ou Rakiata, no Ato 4, para cada tipo de defesa?
4. As metas de resistência por ato estão certas para um novato?
5. Em que nível você costuma ver suportes de segundo e terceiro degrau?
6. Quais desvios valem a pena na hora e quais um novato pode deixar para depois?
7. Em que nível você manda alguém trocar de arma, e quando vale gastar moeda nela?
8. A primeira ascensão deve ser feita logo ou um pouco acima do nível?
9. A ordem do começo do endgame está boa? O que você faria antes?

---

## Fontes

O `robots.txt` de cada site foi lido antes. Maxroll, Game8, Fextralife e outros barram o Claude e **não foram lidos**; o Mobalytics recusou o acesso e ficou de fora.

- Motor do app: árvore 1.0, áreas, frascos, bases e gemas do Path of Building 0.28
- poe2db: https://poe2db.tw/us/Quest
- Wiki da comunidade: [recompensas](https://www.poe2wiki.net/wiki/List_of_quest_rewards), [resistência](https://www.poe2wiki.net/wiki/Resistance), [Sekhemas](https://www.poe2wiki.net/wiki/Trial_of_the_Sekhemas), [Chaos](https://www.poe2wiki.net/wiki/The_Trial_of_Chaos), [Sulphite Potion](https://www.poe2wiki.net/wiki/Sulphite_Potion), [Olroth's Boon](https://www.poe2wiki.net/wiki/Olroth%27s_Boon)
- PoExile: [campanha](https://poexile.com/campaign/), [mortes e resistência](https://poexile.com/campaign/dying/), [endgame](https://poexile.com/endgame/)
- Guides of Exile: [campanha](https://guidesofexile.com/poe2/kampagne), [notas da 1.0](https://guidesofexile.com/poe2/patch-notes-1-0)
- Conquest Capped: [bônus permanentes](https://conquestcapped.com/guides/path-of-exile-2/permanent-stats/), [ascensão](https://conquestcapped.com/guides/path-of-exile-2/ascendancy-points-guide/), [campanha rápida](https://conquestcapped.com/guides/path-of-exile-2/campaign-speedrun/)
- Output Lag: [recompensas](https://outputlag.com/guides/path-of-exile-2-permanent-campaign-buffs-rewards-checklist/), [níveis](https://outputlag.com/guides/path-of-exile-2-1-0-leveling-guide-level-fast/), [endgame](https://outputlag.com/guides/path-of-exile-2-1-0-endgame-atlas-guide-waystones/)
- PoE2 Atlas: https://poe2atlas.wiki/rewards/act-1-to-6-rewards-guide/
- MetaBot: [bônus](https://metabot.gg/en/path-of-exile-2/permanent-bonuses), [provações](https://metabot.gg/en/path-of-exile-2/trials)
- Publicação oficial sobre a troca das escolhas (só pelo resultado da busca): https://x.com/pathofexile/status/2131236238787223975
