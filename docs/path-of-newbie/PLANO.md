# Plano

Situação da versão 0.16.1, em janeiro de 2027.

**A direção:** o app tem de ser útil sem IA nenhuma. A IA é um extra.

## Já funciona

- O app abre com nome, marca e telas próprias, em português e inglês.
- Primeira vez passo a passo: dizer se quer uma IA, criar o assistente e trazer a build. Quem não quer IA vai direto para a build.
- A conversa abre com ChatGPT, Claude, Gemini (pelo Antigravity), OpenCode grátis ou uma chave de API da pessoa (DeepSeek, OpenRouter ou Google), com voz, arquivos, lista de conversas e editar mensagem. Dá para pular a IA e usar o resto.
- **Leveling:** a campanha passo a passo, como estrada ou lista, sem spoilers até a pessoa pedir. O app monta sozinho, sem IA, com o que as fases da build dizem: o próximo passo, as gemas de cada ato e quando trocar de peça. A IA pode completar, e a pessoa volta para o do app quando quiser. Nos mapas, os pontos de uma fase vêm divididos pelos níveis que os dão, e os que chegam aos poucos dizem "até o nível". Um ponto que pode estar sobrando continua à vista até a árvore fechar ou a pessoa dizer que não tem. Se o jogo não conta quais bônus da campanha a pessoa pegou, o app pergunta uma vez se foram todos, e o Sim tem desfazer.
- A build entra sem IA, por arquivo, código, link ou pela lista de builds do PC, e continua lá ao reabrir. Os arquivos podem vir todos de uma vez, e o que não serve aparece com o motivo. Já havia uma build? A pessoa escolhe trocar ou guardar como outra, e a antiga fica inteira na lista. Lê também o arquivo `.build` do planejador do jogo, com a ordem dos pontos.
- **Fases de um guia numa build só:** a pessoa solta os arquivos das fases, e o app junta em ordem de nível quando ela aperta "Usar com 4 fases". Ele mostra os níveis sem fase e, com a página do guia salva junto, diz quais faltam. Sem certeza do nível, ele pergunta. Se veio só uma parte, diz até que nível ela serve. Dois níveis antes de uma fase nova, avisa o que muda, e de novo quando ela começa. Se os arquivos são de dois guias misturados, ele pergunta qual usar. Também junta dois guias da mesma classe: a pessoa diz em que nível um dá lugar ao outro.
- **O app acompanha:** salvou o arquivo da build, a build se atualiza. Se o arquivo passou a ter outra build, ela entra ao lado e a antiga fica inteira. Se a troca tiraria algo que a pessoa aceitou, o app pergunta qual usar. Com a permissão da pessoa, o nível e os pontos vêm do registro do jogo, e a árvore mostra o que ela tem e o próximo ponto.
- Pinturas e símbolos próprios de cada classe.
- **Uma conversa por build:** cada build tem a sua, que continua sempre; sem build, uma geral. Conversa longa se resume sozinha, e as antigas ficam no histórico.
- Jogando, Build e Árvore mostram a build de verdade, calculada pelo motor do Path of Building dentro do app.
- **Você usa e Objetivo:** as peças da pessoa e as da build ficam em quadros separados, com Conjunto 1 e 2, e os números são os do conjunto na tela.
- **Pontos por conjunto de armas:** quantos cada um tem, por que um parou e o que devolver. A pessoa pode informar o número que o jogo mostra.
- **A build dentro do jogo:** o app grava o arquivo que o planejador do próprio jogo mostra, e ele acompanha as mudanças da build.
- **O que o jogo já diz:** recompensas de pontos da campanha, pontos do Atlas, tempo e mortes do último mapa e filtro errado se marcam sozinhos pelo registro.
- Ajustes em janela, com perfil, jeito de falar e "esquecer o que sabe de mim". Se o app fechar no meio, ele pergunta ao abrir se deve terminar; sozinho, não apaga nada.
- A IA lê, muda e abre coisas no PC pedindo antes. A pessoa escolhe, em cada conversa, o quanto ela faz sozinha, e em Ajustes quais pastas já ficam liberadas para ler.
- Relatar um problema pelo besouro, com os dados pessoais cortados antes. Só sai quando a pessoa aperta Enviar; sem internet, espera na fila. A situação e a resposta aparecem em Meus relatos.
- **Memória da IA:** o que a pessoa contou de si para a IA, à vista e fácil de apagar.
- **Documentos:** páginas que a IA monta e a pessoa guarda.
- **Buscar melhorias:** sem IA, na aba O que melhorar: até cinco passos em ordem. Primeiro o que está quebrado, depois o que é de graça, por último a peça para comprar, cada um com os números do motor e um botão. Enquanto o app não conhece todas as peças que a pessoa veste, ele não fala de resistência, atributo nem Spirit e não manda comprar: pede para copiar as que faltam ou dizer que o lugar está vazio, e segue com o que é de graça. Com IA, ela vê o mesmo plano e também pede o dela na conversa, que a pessoa aceita ou desfaz um passo de cada vez.
- **Troca sugerida na conversa:** um suporte, uma peça ou pontos da árvore e da ascendência da build, com antes e depois, aceitar e desfazer. Se não dá para fazer, o cartão diz por quê e o que dá para fazer, e a IA fica sabendo.
- **Ctrl+C num item do jogo:** do que se veste, o app diz se serve para a build; do resto, o que é, o que faz e quanto vale, mesmo sem build. O valor vem só de quem vende na hora. A pessoa desliga em Ajustes > Geral. Os copiados podem ser comparados numa lista.
- **Busca do Ctrl+C por cima do jogo (0.16):** a pessoa escolhe em Ajustes > Geral, por três prévias, o que o Ctrl+C abre: a simples, que é o cartão e o padrão; a média, uma coluna ao lado do inventário; ou a completa, uma janela grande. F9 abre a que ela escolheu, ou a média para quem usa a simples. As três mostram o mesmo valor, com as mesmas buscas. As duas últimas mostram também até dez anúncios da busca que deu o valor, com o que muda do item da pessoa, e só buscam de novo no botão. "Ajustar a busca", no app, usa a mesma peça. Falta provar com o jogo aberto ([roteiro](provas/busca-completa.md)).
- **Joias da árvore:** a pessoa diz qual joia está em qual encaixe, e as contas passam a usar as dela.
- **O que falta na build:** atributos, Spirit, resistências e lugares vazios, na Build. Avisa quando o arquivo pode não contar as recompensas da campanha.
- **O que melhorar:** a pessoa diz quanto tem, e a IA monta na aba o que comprar por bloco de nível, uma peça por lugar, sem quebrar as resistências.
- **Atualizei meus itens:** a IA responde com antes e agora, o pior problema e um passo.
- Mais de uma conta por IA, com o limite de cada uma e a troca pela pessoa.
- Navegador dentro do app. O site oficial de trocas abre sempre no navegador da pessoa, fora do app.
- **Filtro de itens da build:** desligado de início. Um arquivo só do app na pasta do jogo, por cima do filtro da pessoa, que muda com o nível e a fase (`src/main/poe2/session-help`). Acompanha as versões do NeverSink quando a pessoa aceita (`src/main/poe2/neversink`).
- Últimos avisos do app, e um lembrete de olhar os vendedores ao subir de nível.
- **Estatísticas de uso:** quantos usam por dia, semana e mês e quantos estão abertos agora, sem saber quem. Vem ligada, com aviso antes, e desliga em Ajustes, Dados e limpeza. O serviço está em [contagem](../../contagem/LEIA-ME.md).
- Segunda tela.
- **Painel por cima do jogo:** F8 abre e fecha, e a pessoa pode trocar a tecla. Uma janela só, com abas: Agora, Árvore, Campanha ou Atlas, e Itens; no pé, as cotações. Entra no lugar do painel do F6 e da janela flutuante. Falta provar com o jogo aberto ([roteiro](provas/painel-unico.md)).
- **Atlas:** a árvore principal é um mapa que se arrasta e dá zoom, com o próximo ponto e a opção a escolher. Uma rota para cada mecânica, rota pelo que a pessoa quer e importação de rota. Os personagens da mesma liga usam um Atlas só, sem pergunta: pontos, rota e passos. Os três mestres, com as 4 opções que vale pegar em cada um, em ordem, e a próxima em destaque.

## Falta

- **Provar no Windows, com o jogo, o site de trocas e as contas de verdade.** A lista inteira, em ordem, está no [roteiro de prova](provas/090-roteiro-windows.md).
- A lista de O que melhorar e o conjunto com uma IA de verdade, e ver como o site responde quando um item já vendeu ([O que melhorar](COMPRAS.md)).
- Levar para as telas, sem IA, mais do que hoje só a conversa responde.
- Polimento: animações leves e textos.

O que está livre para pegar fica no [briefing](BRIEFING.md).
