# Aba Atlas: como está

Situação em 27/12/2026.

O app já traz o Atlas do jogo em `resources/poe2-atlas`, em português e inglês: a árvore principal e as de Fenda, Delírio, Ritual, Expedição, Abismo e Templo. Um `atlas.json` da própria pessoa, quando existe e está certo, vale no lugar dele. Antes de a pessoa dizer que terminou a campanha, a aba não aparece.

Os dados vêm do RePoE (repoe-fork.github.io/poe2) e saem de `config/scripts/poe2/generate-atlas.mjs`. **O que a fonte não diz, o app não inventa:**

- O total de pontos que o jogo dá em cada árvore: aparece como não informado.
- O livro do Templo: o jogo não tem um. O símbolo da árvore é a tábua dela no próprio jogo.

**Templo é a árvore que os dados chamam de Incursion.** No jogo ela aparece como Temple, então o app mostra Temple em inglês e Templo em português. A troca está na lista `TREES` do gerador, para não se perder quando os dados forem gerados de novo. O código `tree-7` e o desenho `incursion` ficam como estavam, e por isso as rotas já guardadas abrem. As que o app chamou de "Rota de Incursão" aparecem com o nome novo (`formerNames`, em `atlas-words.ts`). A IA e a busca entendem Incursion, Incursão, Temple e Templo. Itens e modificadores com a palavra Incursion não mudam.

**As opções dos pontos de escolha e o que cada ponto pede** estão em `config/scripts/poe2/atlas-options/options.json`, e os códigos do jogo em `log-ids.json`, na mesma pasta. O gerador junta os dois. Com os arquivos já gerados, `node config/scripts/poe2/apply-atlas-options.mjs` faz só essa junção. São 48 pontos com opções, 30 deles na principal. Texto que conta chefe, lugar ou história sai sem `safe`, e a lista do que conta está em `game-texts.mjs`.

Os 87 ícones de ponto vêm de `config/scripts/poe2/generate-game-art.py`, pelo número do ponto e pelo caminho inteiro do desenho no jogo. As origens estão no `NOTICE`. Ponto com desenho que o app não tem aparece com a moldura e uma marca simples.

As telas foram conferidas num navegador escondido, com marcações inventadas. Falta abrir no app de verdade no Windows e conversar com uma IA de verdade.

## O caminho do Atlas

### Árvore principal: já vem pronta

Todo mundo preenche a árvore principal inteira, e só a ordem muda. Quem nunca mexeu nela já vê a **Ordem recomendada** no mapa, acesa, sem IA e sem pergunta. Nada é gravado até a pessoa fazer algo.

- **A tela é um mapa só, como o da aba Árvore** (`atlas/main`): arrastar, roda do mouse no ponto do cursor, mais e menos, com as mesmas peças de `tree/` e o molde de `map-room`. As árvores das mecânicas usam a mesma tela, e a faixa embaixo troca de uma para outra.
- **O mapa abre perto do próximo ponto.** "Árvore inteira" mostra tudo e "Ir ao próximo" volta. Depois que a pessoa mexe no mapa, ele só anda quando ela pede, nem quando o jogo marca um ponto.
- **A coluna ao lado é fixa, e o próximo ponto nunca fica atrás dela.** Ela mostra o próximo ponto ou o que a pessoa clicou, e a opção a pegar. Até quatro opções aparecem na ordem do jogo; com mais, as outras ficam em "Ver as outras", depois da recomendada. Em janela estreita, a coluna vai para baixo do mapa.
- **A opção mostra tudo o que faz,** também a segunda linha, e avisa quando algo dela está escondido.
- **Marcar o ponto aberto fecha o ponto** e o próximo aparece. "Árvore completa" só é dito com a árvore cheia; no fim de uma rota menor é "Rota concluída".
- **Esc fecha uma coisa por vez:** a lista de opções, a busca, o ponto aberto e a rota sendo feita. O foco vai para o que ficou no lugar.
- **O que é raro fica nos três pontos:** mudar, montar, importar, copiar e remover rota, recomeçar e, quando há, as opções diferentes da rota.
- **No mapa, só o próximo e os três seguintes têm número.** O nome do próximo é o título da tela, e o dos outros aparece com o mouse em cima. O número conta primeiro o que a pessoa já colocou, na ordem que for, e a rota segue daí. De longe, os pontos viram bolinhas da cor do estado.
- **Com o app acompanhando o jogo,** o ponto é marcado sozinho e "Já coloquei" vai para os três pontos. Se faltar saber a opção, a tela pergunta no pé da coluna, com a recomendada a um clique, e o próximo passo não espera.
- **Ponto com nome escondido** aparece como "Ponto" e o número dele, com uma linha dizendo por que o nome está guardado.
- **A tela e a IA contam pontos, não passos.** Os cinco pontos que o jogo dá de graça na principal não têm número nem entram na conta: são 75 pontos, nos dois lugares da tela. O código está em `route-points.ts`.
- **Onde muda:** `src/shared/poe2/atlas-tools/recommended-order.ts`. Ele lê a ordem e as escolhas de `config/scripts/poe2/atlas-options/recommended.json`. Nome que some num Atlas novo é pulado, e um teste confere todos contra o Atlas do app.
- **Divine Power é o último a abrir no jogo.** A rota nunca passa por ele para chegar em Matriarch's Power ou Patriarch's Power, com qualquer conjunto de pontos já colocados.
- **Qual opção a rota pede** (`recommended-options.ts`): a mais cara, quando depende do preço e o app tem preços; a do atributo da armadura da build, quando depende dele; a que ainda não foi tomada, quando dois pontos dividem a lista. Sem saber, vale a sugestão da lista, e o motivo diz isso. Onde tanto faz, a rota não pede nenhuma.
- **A rota guardada não muda depois.** A opção é decidida quando a rota é feita, com os preços daquele momento.
- **Quem já tinha rota ou pontos** fica com o que tem, e a recomendada aparece como botão.
- **O que o mapa obriga:** Cataclysm's Wake e Civil Turmoil vêm antes do pedido, porque ficam no caminho de Environment of the Exceptional e de Spires of the Precursors.
- **O que o ponto exige antes:** quando o jogo diz, está em `requires`. O botão "Ainda não posso pegar este" passa o ponto para depois dos três próximos possíveis.
- **A árvore principal não tem ponto que fale das seis mecânicas**, então escolher uma não muda a ordem dela.

### Mecânicas: aqui há escolha

**Na árvore de cada mecânica**, os botões embaixo do mapa falam só dela, pelo nome: fazer a rota, nova rota, pedir para a IA melhorar e montar sem a IA (`TreeRoute.tsx`). "Voltar" e "Desfazer" só aparecem ali quando não mexem em outra árvore; as rotas guardadas, que valem para o Atlas inteiro, ficam na principal. O estado de espera diz de qual árvore é o pedido, também quando a pessoa já foi para outra (`RouteAsked.tsx`).

**A IA não consegue mexer em outra árvore num pedido desses.** A janela reconhece a frase do botão na última mensagem da pessoa (`treeAsked`) e recusa a rota que traga outra árvore, a principal inclusive, ou que tire alguma. A recusa diz à IA qual árvore mandar. Se a pessoa escreve com as próprias palavras, vale só a instrução.

**Na árvore principal**, embaixo do mapa fica "Qual mecânica primeiro?", com "Quero escolher o caminho" (as seis, com uma linha cada) e "Pode fazer o caminho". O clique manda a mensagem na conversa em nome da pessoa. O rascunho dela fica no campo, também quando o clique começa uma conversa nova, e se a IA estiver ocupada o pedido espera e a aba diz isso.

Sem IA, com o limite no fim ou sem resposta, o app monta a rota da mecânica clicada (`ready-routes.ts`), diz que foi ele e oferece "Desfazer". "Pode fazer o caminho" usa Ritual para personagem novo ou frágil (sem build, abaixo do nível 75, com menos de 2.000 de vida e escudo somados, ou que disse que morre com facilidade) e Expedição para os outros. **Os números 75 e 2.000 são escolha nossa, não do jogo.**

Quando a pessoa pede uma rota sem dizer a mecânica e a IA responde com uma pergunta, o app põe os botões na conversa (`RouteQuestion.tsx`), com qualquer IA.

### Os mestres do Atlas

**Mestres** é a última entrada da faixa. Dentro dela, Hilda, Doryani e Jado, cada um com as 4 opções que vale pegar, em ordem (`atlas/masters/MastersRoom.tsx`).

- **A ordem vem de guias da versão 1.0, não de medição,** e a tela diz isso. Ela mora em `src/shared/poe2/atlas-masters/atlas-masters.ts`, e o porquê de cada opção em `masters-words.ts`.
- **O app não diz qual mestre é o melhor nem promete duas opções da mesma linha:** os guias discordam. Quando a próxima é de uma linha que a pessoa já usou, a tela diz qual vem depois, e "O jogo não deixou" passa para ela.
- **Quem quase não morre e usa Pedra-guia com 6 modificadores** liga isso no Doryani, e Stitch the Flesh vai para terceiro.
- **A marca é da pessoa.** O registro do jogo não grava essas escolhas. Elas ficam em `trees.masters` do Atlas da liga, com desfazer, como os pontos. O número de cada opção (101 a 112, 201 a 212, 301 a 312) nunca pode mudar.
- **Os efeitos vêm do RePoE,** em português e inglês: `node config/scripts/poe2/generate-atlas.mjs <pasta> --masters` faz só eles. O nome, a linha e o número de cada opção não estão no RePoE: ficam em `config/scripts/poe2/atlas-options/masters.json`, copiados de guias. **Os nomes estão em inglês nas duas línguas**, porque não achamos os oficiais em português.
- Texto que conta história sai sem `safe` e fica escondido, também para a IA. As 12 recomendadas não têm nenhum.
- A IA sabe dos mestres por `find_atlas_points` (`masters-for-ai.ts`), com as marcas da pessoa e o que os guias não resolvem.

### As ferramentas da IA

- `find_atlas_points`: procura por nome, efeito ou mecânica em todas as árvores, com o caminho e o custo. Com um mestre ou uma opção dele, responde o que vale pegar.
- `make_atlas_route`: a IA diz o que importa, e o app liga, põe em ordem, conta e devolve o que não coube. Nome que não existe volta como erro, com os parecidos. A mecânica dita primeiro abre o cartão. Com `back`, volta a rota de antes: é o "não gostei, volta".

Elas rodam na janela (`answer-ai.ts`), onde estão os pontos e os spoilers. O programa principal pergunta por `poe2-atlas:asked` e espera a resposta por até 8 segundos. A resposta traz `[atlas route]` e um número, e a conversa mostra o cartão (`RouteOffer.tsx`). No acesso total, a rota só entra direto quando a frase da própria pessoa começa pelo pedido ("monta uma rota de Breach", "não gostei, volta"). Pergunta, dúvida ou comentário recebe o cartão (`asked-for-route.ts`).

### Rotas guardadas

Cada Atlas guarda as rotas em `routes`, a que está em uso em `route`, a de antes em `before` e a hora em que a de agora foi escolhida em `routeAt`. Usar uma rota muda todas as árvores numa gravação só. **Os pontos já colocados nunca mudam**, e a rota que estava em uso fica guardada. Uma rota do cartão, usada mais tarde, só muda as árvores para as quais foi feita. Ficam até 20 cartões não usados e 40 rotas já usadas. O código está em `atlas-routes.ts`.

## Onde fica o arquivo da pessoa

O nome é sempre `atlas.json`:

- App instalado: `%APPDATA%\poe2-app\atlas.json`
- Desenvolvimento no Windows (`abrir.ps1`): `.path-of-newbie\dados\perfil\atlas.json`

O app lê o arquivo quando abre. Depois de trocar o arquivo, feche e abra o app.

Para conferir antes, com a mesma leitura do app:

```
node_modules/.bin/bun config/scripts/poe2/conferir-atlas.ts caminho/atlas.json
```

Ele diz quantos pontos, rotas e trechos leu, ou onde está o erro, como `trees[0].nodes[12].edges: 77 goes to a point that is not in the tree`. No app, o mesmo erro sai no registro do programa principal, e vale o Atlas que vem no app. Um erro só já recusa o arquivo inteiro.

## Formato

Os tipos estão em `src/shared/poe2/atlas/atlas-types.ts` e a conferência em `atlas-package.ts`. Exemplo inventado e completo:

```json
{
  "format": "path-of-newbie/atlas-package",
  "schema": 1,
  "version": "1.0",
  "language": "en",
  "source": "de onde vieram os dados",
  "trees": [
    {
      "id": "main",
      "kind": "main",
      "name": { "text": "Exemplo", "safe": true },
      "points": 10,
      "nodes": [
        {
          "id": 1,
          "x": 0,
          "y": 0,
          "kind": "start",
          "name": { "text": "Início", "safe": true },
          "edges": [2]
        },
        {
          "id": 2,
          "x": 10,
          "y": 0,
          "kind": "small",
          "name": { "text": "Ponto pequeno", "safe": true },
          "effects": [{ "text": "Efeito inventado", "safe": true }],
          "edges": [3]
        },
        {
          "id": 3,
          "x": 20,
          "y": 0,
          "kind": "choice",
          "name": { "text": "Nome de um chefe", "neutral": "Ponto de escolha" },
          "effects": [],
          "edges": [],
          "options": [
            { "id": "a", "name": { "text": "Opção A", "safe": true }, "effects": [] },
            { "id": "b", "name": "Opção com nome de lugar", "effects": [] }
          ],
          "requires": { "text": "Vencer um chefe", "neutral": "Terminar um mapa difícil" },
          "level": 2,
          "icon": "escolha"
        }
      ]
    }
  ],
  "routes": [
    {
      "id": "feita-a-mao",
      "tree": "main",
      "name": { "text": "Rota de exemplo", "safe": true },
      "parts": [
        {
          "title": { "text": "Começo", "safe": true },
          "goal": { "text": "Abrir o caminho", "safe": true },
          "warning": { "text": "Sem pressa", "safe": true },
          "steps": [
            { "point": 2, "reason": { "text": "Abre o caminho", "safe": true } },
            {
              "point": 3,
              "option": "a",
              "reason": { "text": "Deixa os mapas mais calmos", "safe": true },
              "gate": { "text": "Seus últimos três mapas foram tranquilos?", "safe": true }
            }
          ]
        }
      ]
    }
  ],
  "segments": [
    {
      "id": "calma",
      "tree": "main",
      "fit": { "goals": ["safety"], "survival": "steady" },
      "title": { "text": "Mapas calmos", "safe": true },
      "steps": [{ "point": 3, "option": "a", "reason": { "text": "Menos perigo", "safe": true } }]
    }
  ]
}
```

### Textos e spoilers

Todo texto pode vir de três jeitos. Com spoilers desligados:

| No arquivo                            | O que aparece                                                                     |
| ------------------------------------- | --------------------------------------------------------------------------------- |
| `{ "text": "...", "safe": true }`     | O texto. Só para o que alguém leu e não fala de chefe, facção, lugar nem história |
| `{ "text": "...", "neutral": "..." }` | A versão neutra                                                                   |
| `"..."`                               | Um texto genérico, como "Ponto 6" ou "Bônus escondido"                            |

**Na dúvida, não ponha `safe`.** Isso vale também para títulos, motivos, avisos e travas.

**Os códigos precisam ser neutros.** O `id` de árvore, opção, rota e trecho é um texto do arquivo, e o app não sabe se ele conta um spoiler. Use `opcao-1`, `arvore-2`, `trecho-3`. Nunca use nome de chefe, facção, lugar ou mecânica, nem abreviado.

Quando o nome está escondido, o app também esconde o código: a tela e o texto copiado mostram "opção 2", e a IA recebe só números. É uma segunda proteção, não licença para pôr nome no código.

### Campos

- **`version`**: até 20 letras. **`language`**: idioma do jogo, como `en` ou `pt-BR`.
- **`kind` da árvore**: `main` (exatamente uma) ou `mechanic`.
- **`points`**: o máximo de pontos que se pode colocar naquela árvore. Sem ele, a tela diz que o total não é informado.
- **`bends`** (da árvore): linhas curvas, como `[ponto, vizinho, raio]`. O raio negativo curva para o outro lado.
- **`kind` do ponto**: `start` (início), `free` (grátis), `choice` (escolha), `notable` (notável) ou `small` (pequeno). Início e grátis custam 0; os outros custam 1.
- **`log`** (do ponto): como o registro do jogo chama aquele ponto, em letras, números e `_`. Não chega à tela nem à IA. Sem ele, o app não marca o ponto sozinho.
- **`x` e `y`**: de -1.000.000 a 1.000.000, em qualquer unidade. Um valor diferente de zero, mas menor que 1e-30, é recusado. O app ajusta a distância para o mapa. Pontos quase colados perto de outros muito distantes são recusados, porque o mapa não caberia na tela.
- **`edges`**: os vizinhos. Basta listar de um lado, e o app completa o outro.
- **`requires`**: texto do que é preciso antes. **`level`**: número só para mostrar. **`icon`**: uma chave curta, nunca endereço, das artes que o app já tem. Na árvore, é o livro dela. **`iconTells`**: `true` quando o desenho é o retrato de alguém; com o nome escondido, o desenho também fica escondido.
- **`id` de árvore, rota, trecho e opção**: letras minúsculas sem acento, números e hífen, até 40.
- Opcionais: `effects`, `options`, `requires`, `log`, `level`, `icon`, `iconTells`, `routes`, `segments`, `fit`, e tudo da parte e do passo menos `steps` e `point`.

### Os dois erros mais prováveis na conversão

1. **Toda árvore precisa de um ponto `start`**, também as de mecânicas.
2. **A rota pronta lista todos os pontos do caminho**, um passo por ponto, na ordem, inclusive os grátis e os de passagem, sem repetir nenhum. Só os trechos (`segments`) podem pular pontos: ali o app completa o caminho.

### O que é recusado

Arquivo acima de 4 MB, link em vez de arquivo, campo desconhecido, texto com mais de 600 letras, quebra de linha (também as escondidas, U+2028 e U+2029), marcação (`<b>`), endereço de script, vizinho ou opção que não existe, distância fora de proporção, e rota pronta que não segue ligada, repete ponto ou passa do total. Limites: 20 árvores, 3000 pontos por árvore, 50 rotas, 200 trechos.

## Rota pela build

As regras estão em `atlas-build-route.ts`. **Elas não sabem nada do jogo.** Comparam o que o arquivo diz de cada trecho (`fit`) com o que a pessoa respondeu:

| Campo do `fit`        | Valores                                              | Regra                            |
| --------------------- | ---------------------------------------------------- | -------------------------------- |
| `goals` (obrigatório) | `currency`, `gear`, `experience`, `bosses`, `safety` | Serve a um dos objetivos         |
| `damage`              | `physical`, `fire`, `cold`, `lightning`, `chaos`     | O dano principal está na lista   |
| `defence`             | `armour`, `evasion`, `energy-shield`                 | A defesa principal está na lista |
| `clear`               | `slow`, `steady`, `fast`                             | Mata pelo menos nessa velocidade |
| `survival`            | `fragile`, `steady`, `sturdy`                        | Aguenta pelo menos isso          |
| `company`             | `solo`, `group`                                      | Joga desse jeito                 |

- **Ordem:** objetivos na ordem da pessoa, depois o que exige menos, depois o mais perto.
- **Caminho:** o app liga os trechos pelo caminho mais barato, conta os pontos já colocados e nunca passa do total. O trecho entra inteiro ou fica de fora, com o motivo.
- **Opção:** se o trecho pede uma opção, a rota sempre diz qual. Se o ponto já está colocado, aparece um passo só para a escolha. Dois trechos que pedem opções diferentes no mesmo ponto não entram juntos.
- **Pontos demais:** se a pessoa já colocou mais do que o total, a tela diz quantos passaram.
- **Arquivo sem `fit`:** a tela diz que não dá para montar por ali e tem o botão "Voltar".
- **O que as regras não sabem:** trecho sem `fit`, ou que depende de uma resposta em branco, fica fora e aparece em "As regras não sabem".
- **A pessoa responde.** O arquivo da build não traz tipo de dano nem velocidade de matar. O app mostra os números da build ao lado das perguntas, mas não responde por ela. Outra build começa sem respostas.

Ao converter o guia: a rota de quem o escreveu vai em `routes`, como rota pronta. Em `segments`, corte trechos menores e escreva o `fit` só do que se sabe. Sem certeza, deixe sem `fit`.

## Opções e perguntas da rota

- "Já coloquei até aqui" só marca a opção do ponto que está na tela. As dos pontos do caminho são pedidas depois, uma por vez.
- Se há uma pergunta no meio do caminho, ela aparece antes do botão.
- Se a rota pede uma opção que não existe mais no arquivo, a tela avisa e nenhuma é marcada.
- Se a pessoa marcou uma opção diferente da que a rota pede, a aba avisa e a rota continua.

## O app marca sozinho

Com o app acompanhando o jogo, cada ponto do Atlas tomado ou devolvido no jogo muda no app na hora. Ao abrir, o app também recupera o que já estava no registro, uma vez só, mesmo de antes desta versão.

**No programa principal** (`live/atlas-lines.ts`): a linha é a mesma dos pontos da árvore do personagem, reconhecida pelo campo `log`. Conversa não passa, e nada dela é lido, guardado ou mostrado. Um `atlas.json` próprio sem o campo `log` é lido uma vez só. As linhas ficam em `poe2-live.json`, no campo `atlas`, com a versão do Atlas; se ela muda, o registro é lido de novo do começo. Cada linha é do personagem que jogava. Quando o registro não diz quem era, a linha fica sem dono.

**Na janela** (`follow-game.ts` escolhe as linhas, `atlas-from-game.ts` aplica):

- **Uma liga, um Atlas** (`one-league.ts`, `league-atlas.ts`): no jogo, todos os personagens da conta na mesma liga usam o mesmo Atlas. O app junta tudo sozinho, sem perguntar: pontos, opções, rota, passos feitos e respostas. Vale para as sete árvores e para o que a IA lê. Um personagem novo continua de onde os outros estão.

  ![Os pontos de dois personagens](visual/atlas-novo/uma-liga-1440x900.webp)

- **Outra liga:** o registro não diz a liga. O app só separa quando os pontos provam: alguém tomou de novo um ponto que já estava tomado, e ninguém o devolveu. Se um personagem só chega ao começo da árvore pelos pontos do outro, os dois são da mesma liga, mesmo com um ponto repetido. A prova fica em `apart`, no arquivo, e continua valendo se o registro for apagado. Quem jogou há mais de 30 dias, perto de um personagem já separado, vai com ele. Antes do primeiro ponto repetido, os pontos da liga velha ainda aparecem.
- **A pessoa corrige:** embaixo do mapa, "Separar: é de outra liga" separa o personagem da tela, com os pontos dele, e "Juntar: é da mesma liga" junta de volta. O que a pessoa diz vale mais do que os pontos. Quem já tinha respondido "sim" ou "não" em versões antigas continua como estava.

  ![O botão, embaixo do mapa](visual/atlas-novo/outra-liga-1440x900.webp)

- **Nada muda de lugar:** cada build guarda o que foi feito com ela, e a tela mostra a soma. Por isso separar e juntar não perde ponto. Tirar um ponto da tela tira de todos.
- **A rota é da liga.** Mudar a rota da liga muda para todos. Escolher outra rota vale só para aquele personagem, e voltar à da liga faz ele acompanhar a liga de novo. Quem não tem rota própria vê a última escolhida, e marcar um ponto não muda isso. A lista mostra também a rota em uso nos outros, até de uma build que saiu da lista (`league-routes.ts`). Se duas builds usam ou guardam a mesma rota e uma delas a muda, a mudada ganha um id novo, e nenhuma apaga a outra.
- **O que continua de cada personagem:** campanha, recompensas da campanha e do endgame que o jogo dá a cada um, nível, árvore, itens e gemas. Quem ainda está na campanha não vê o Atlas porque outro chegou lá.
- **Linha sem dono:** só entra quando todos os personagens que podem estar no fim de jogo são desta liga.
- **O que a pessoa marcou à mão nunca sai por causa do registro.** O jogo só tira o ponto que ele mesmo marcou ou confirmou. Um ponto só marcado à mão e devolvido no jogo continua marcado, e a pessoa o tira na tela.
- **Linha velha não volta.** Cada ponto guarda a última linha seguida (`game`, em cada árvore). Se a pessoa tira o ponto depois, ele fica fora até o jogo dizer algo novo. Apagar o registro não muda nada.
- **Registro cortado:** se o ponto está longe dos outros e só há um caminho até ele, o caminho entra junto. Com dois caminhos, entra só o ponto. A data que o registro já deu a um ponto do caminho nunca é trocada por uma mais velha.
- **Ponto de escolha:** o jogo não diz a opção. O ponto entra sem ela, e a rota segue adiante. Uma rota feita depois, que peça a opção daquele ponto, volta a perguntar.
- **Desfazer** volta o que a pessoa fez, e o que o jogo disse continua.

## Copiar a rota

O texto copiado sempre cabe no que o app aceita de volta. Em rotas enormes, os motivos e títulos são encurtados com "…"; pontos, opções, perguntas e avisos ficam.

## O que cada build guarda

O que foi feito com cada build fica guardado com ela, e a tela junta o que é da mesma liga (veja "O app marca sozinho"). Importar de novo o mesmo personagem não apaga nada. O que já estava guardado antes desta mudança passa para a primeira build aberta.

Desde a 0.2.3 isso mora num arquivo do app, `poe2-atlas-points.json`, na pasta de dados e fora da pasta onde as IAs trabalham. Antes ficava no armazenamento da janela, que leva segundos para chegar ao disco: um ponto marcado pouco antes de uma queda se perdia.

**Arquivo estragado:** antes de escrever outro, o app guarda o estragado como `poe2-atlas-points-damaged.json`, no mesmo lugar. Só o último fica, e um sem nada dentro não toma o lugar de um que ainda tem pontos. A tela do Atlas diz o que aconteceu até a pessoa clicar em "Entendi".

- **Gravar:** o arquivo novo é escrito ao lado e trocado de uma vez. Uma queda no meio deixa o de antes ou o novo, nunca um pela metade. Se o PC recusar, a aba avisa e o app tenta de novo a cada 5 segundos.
- **O que já existia:** é lido da janela uma vez, só quando ainda não há arquivo. O antigo (`poe2.atlas.v3`, `poe2.atlas.v2` e `poe2.atlas-answers.v1`) só é apagado depois que o arquivo é lido de volta igual.
- **Arquivo que existe e não abre:** a aba espera e nada é gravado por cima.
- **Quem grava:** só a janela do app, por um canal que confere o formato (`atlas-points-text.ts`) e não recebe nome de arquivo.

A resposta "terminei a campanha" e a decisão de cada cartão continuam no armazenamento da janela. Se uma queda levar a decisão de um cartão aceito, os passos continuam na rota: o cartão diz que não há nada novo, e eles não entram duas vezes.

Quando chega uma build, a mesma importação, o mesmo link, o mesmo conteúdo ou o mesmo arquivo em nível maior continua com o que já tinha. Qualquer outra começa sem nada próprio e mostra o Atlas da liga. O app nunca pergunta.

A linha embaixo do mapa diz de quem são os pontos e a rota. "Trocar" só aparece quando há um Atlas de fora da liga.

### Textos escondidos na rota guardada

Com spoilers desligados, o que fica guardado no PC não leva os textos escondidos da rota: no lugar de cada um vai um número, junto da versão neutra quando há uma, e o app busca o texto no arquivo quando abre. Desligar os spoilers limpa na hora o que já estava guardado.

Se o texto foi corrigido no arquivo, o app o encontra pelo lugar: a árvore, a rota (ou o trecho) e o ponto. Isso vale para rota pronta e rota pela build, enquanto a pessoa não troca o nome da rota. Se não achar, a versão neutra fica na tela. Um texto que deixou de ser `safe` no arquivo também some da rota guardada.

O nome escrito por cima de um nome escondido também se esconde com os spoilers. Para ter um nome próprio sempre visível, apague o campo todo e escreva de novo.

Os textos que não vieram do arquivo (rota importada e motivos da IA) não têm onde ser buscados. Com spoilers desligados, eles somem ao fechar o app, e a tela segue dizendo que há algo escondido. Pontos, opções e perguntas a responder ficam.

## A IA propõe passos (conversas antigas)

As instruções da IA não pedem mais este bloco: `make_atlas_route` ficou no lugar dele. O cartão continua para as conversas que já o tinham.

1. A pessoa pergunta na conversa o que colocar. A IA responde e termina com um bloco `poe2-atlas`, que a pessoa não vê.
2. O app confere o bloco como dado de fora e mostra, embaixo da resposta, um cartão com os passos, a opção e a pergunta de cada um. É o mesmo lugar e a mesma forma do cartão da troca.
3. Só "Aceitar" muda a rota, e os passos entram sempre no fim dela. Enquanto a pessoa não responde, o cartão acompanha os pontos e a rota de agora. Se os passos deixam de caber, ele avisa e não oferece o botão.
4. "Desfazer" tira os passos e também as respostas dadas às perguntas deles. Vale enquanto eles são o fim da rota, também depois de fechar e abrir o app. Se a rota mudou depois, o cartão diz isso, e ela se muda na própria aba.
5. Só o cartão mais novo da conversa decide, mesmo que venham outras respostas sem passos. Um cartão antigo diz o que aconteceu: entrou, ficou de fora ou não foi respondido. Um cartão feito para o Atlas de outra build também não decide.

O app guarda a resposta da pessoa a cada cartão em `poe2.atlas-cards.v1`, só com números: os textos da IA ficam na conversa. O cartão está em `AtlasOffer.tsx`, as decisões em `atlas-proposal.ts`, e quem acha o mais novo é `src/shared/poe2/newest-atlas-answer.ts`.

O bloco:

````
```poe2-atlas
{"tree":1,"title":"poucas palavras","steps":[{"point":123,"option":1,"reason":"uma frase curta"}]}
```
````

`tree` e `option` são o lugar na lista, a partir de 1. Vale só o primeiro bloco da resposta que esteja fora de citação e de código, mesmo que ele esteja quebrado: um bloco bom depois dele não conta. Numa resposta que chegou ao fim, bloco sem fechamento não esconde o texto que vem depois. Numa resposta interrompida no meio do bloco, tudo do começo do bloco em diante fica escondido, e um cartão diz que a sugestão veio cortada. Quem sabe que ela foi interrompida é a própria conversa (`stopped-answers.ts`). Bloco em citação, em lista ou colado no texto não aparece cru, mas também não vira cartão com passos. São no máximo 8 passos. O relato leva a conversa como ela aparece na tela, sem o conteúdo do bloco. O leitor está em `atlas-block.ts` e `atlas-block-lines.ts`, e as instruções da IA em `atlas-told.ts`. O bloco `poe2-swap`, das trocas da build, é separado, e vira cartão também colado no texto, em negrito ou em lista, mas não em citação: a mesma resposta pode ter os dois, um depois do outro, e cada um vira o seu cartão. Quem junta as duas leituras é `src/shared/poe2/answer-blocks.ts`.

### O que a IA recebe

Só depois da campanha, com arquivo e build abertos:

- **Em toda conversa:** uma linha com os números de cada árvore (total, colocados e pontos que faltam na rota).
- **Junto da mensagem:** os detalhes, quando a pessoa escreve "Atlas" ou está com a aba aberta. Com a aba aberta e nada mudado, eles não se repetem; só contam como enviados depois que a IA leu a mensagem. Se ela foi cancelada antes, ou se não dá para saber, eles vão de novo. A pessoa não os vê na conversa. O encaixe está em `src/main/poe2/atlas/companion-session.ts`.

Os detalhes têm no máximo cerca de 9.000 letras, divididas entre as árvores, e são sempre os de agora. Toda árvore com rota leva os próximos passos, com textos mais curtos se faltar espaço:

- `routeNext`: os 5 próximos passos da rota. Sugerir um deles é seguir a rota: o cartão diz isso e não muda nada;
- `canPropose`: os pontos que a IA pode mesmo propor, fora da rota e dentro do total;
- só os nomes e efeitos que a tela mostra. O que está escondido vai como escondido. Textos muito longos são cortados.

O app guarda isso em `atlas-summary.json` e o reescreve a cada mudança. Antes de mandar à IA, o programa principal confere cada campo (`atlas-told-check.ts`) e recusa o resumo inteiro se algum não for o que o app escreve. Desligar os spoilers reescreve o arquivo sem os nomes na hora. Quando não há o que contar, o arquivo fica vazio.

**"Esquecer o que escrevi sobre mim"** apaga as respostas do Atlas de todas as builds e esvazia esse arquivo. Pontos, rota, a resposta sobre a campanha, a build e as trocas aceitas ficam, e a tela diz isso. O arquivo só volta, sem as respostas, quando a pessoa abre ou muda o Atlas de novo. Da cópia de um arquivo estragado sobram só o nome da build, os pontos marcados e os pontos da rota. Abrir o app nunca apaga nada: se o pedido parou no meio, um aviso diz o que ainda pode restar e pergunta se é para terminar (`UnfinishedForget.tsx`).

## Segurança

A lista `src/shared/poe2/ipc-allowlist.ts` ganhou estas entradas:

- `poe2-atlas:get-data` (`poe2Atlas.getData`). **Motivo:** a tela não pode abrir arquivos da pasta de dados. A chamada só lê, não recebe nada e sempre devolve o mesmo arquivo já conferido.
- `poe2-atlas:asked` e `poe2-atlas:answered` (`poe2Atlas.onAsked` e `answered`). **Motivo:** as ferramentas da IA precisam dos pontos e das rotas, que só a janela tem. A janela responde só ao que o programa principal perguntou, e só texto.
- `atlas-summary.json`, entre os arquivos da conversa. **Motivo:** só a tela sabe os pontos e as respostas da pessoa, e a IA precisa deles para propor passos.

**Mudou:** antes, nada do Atlas ia para a IA. Agora vai o que está acima. Ele sai do computador junto com a conversa, para o serviço da IA que a pessoa usa. O texto do arquivo entra como dado, nunca como instrução.

## Para decidir

- **Selo "Opinião da IA" na direita.** O pedido foi marcar esses passos, mas a regra do projeto diz que a IA fala só na conversa. Hoje aparece uma linha curta de origem, sem conselho.
- **Motivos da IA.** Com spoilers desligados, eles ficam escondidos, porque ninguém os conferiu.
- **Custo dos pontos.** Início e grátis custam 0, os outros 1, e cada árvore tem o próprio total. É suposição, ainda sem confirmação.

## O que falta

- Testar no app de verdade: arquivo real, conversa com uma IA e Windows.
- Quem não importou build não recebe a pergunta da campanha, porque ela depende do nível 60. A resposta pode ser dada em Ajustes, na página Geral.
- Mostrar o mapa também sem build importada.
- Resolver a fonte dos dados antes de pôr qualquer Atlas no app.

## De onde poderiam vir dados com licença

| Fonte                                                   | Licença                    | Tem o Atlas do PoE 2?                  |
| ------------------------------------------------------- | -------------------------- | -------------------------------------- |
| Path of Building PoE2 0.28.0, em `resources/pob-engine` | MIT                        | Não                                    |
| `grindinggear/poe2-skilltree-export` 1.0.1              | Sem licença aberta, da GGG | Não. Só a árvore do personagem         |
| `grindinggear/atlastree-export` 3.30.0                  | Sem licença aberta, da GGG | Não serve: é do primeiro Path of Exile |

O caminho mais limpo é pedir à GGG que publique o Atlas do PoE 2.
