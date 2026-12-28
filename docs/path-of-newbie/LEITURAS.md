# O que o app lê do jogo sozinho

O app só lê: o registro `Client.txt` e a pasta do jogo em Documentos. Só vale linha de sistema inteira, no formato exato. O que alguém escreve no chat começa com o nome ou com a marca do canal, e nunca passa por uma dessas.

## Campanha

As recompensas de pontos e o fim de cada ato se marcam sozinhos: [como](CAMPANHA.md#os-24-pontos-agora-têm-sinal).

## Genesis Tree: por que não

O jogo escreve `You have received a Genesis Tree Currency Skill Point.`, e o mesmo com Amulet, Belt e Ring. O app não lê essas linhas, de propósito:

- **É outra árvore.** Os pontos dessas linhas são gastos na Genesis Tree, no Monastery of the Keepers. A árvore de Breach do app é a do Atlas, com pontos do Atlas. Ela só cita a Genesis Tree, em bônus que dão pontos extras a ela.
- **O app não tem os dados dela:** nem os pontos, nem as ligações, nem uma rota. Não dá para dizer qual é o próximo.
- **Mostrar na aba de Breach levaria ao erro:** a pessoa procuraria no Atlas um ponto que não se gasta lá.

Vale voltar a isso quando houver uma fonte com os pontos dela que possa ir junto com o app. A linha diz o tipo e a hora, então o resto seria simples.

## Filtro

Das configurações do jogo só saem três campos: idioma, `item_filter` e `item_filter_loaded_successfully`. Com o filtro do app ligado (`src/main/poe2/session-help/filter-in-game.ts`):

- **O certo está em uso:** o aviso de escolher some sozinho.
- **Outro está em uso:** uma linha diz isso e onde escolher. "Quero o outro" cala o aviso de vez; desligar e ligar o filtro o traz de volta.
- **O jogo carregou outro no lugar:** `item_filter_loaded_successfully` traz o nome do filtro que carregou, não `true` ou `false`. Se o escolhido é o do app e o carregado é outro, em configuração mais nova que o arquivo do app, uma linha pede para recarregar. Vazio ou ausente não acusa nada: ninguém viu ainda o que o jogo grava quando nenhum carrega.
- **Leitura cortada:** o jogo pode estar escrevendo o arquivo na hora em que o app lê, e meio nome parece outro filtro. O app só avisa quando duas leituras seguidas dizem o mesmo.
- **Recarregou depois da última mudança?** O jogo não diz. A configuração traz qual filtro foi escolhido e qual carregou, sem dizer quando, e o jogo a reescreve por outros motivos. Só uma coisa prova: o jogo ter sido aberto depois da mudança, pelo começo do registro (`LOG FILE OPENING`). Fora isso, o aviso fica até a pessoa dizer que recarregou.

O app olha a hora do arquivo a cada 10 segundos e só o lê se ela mudou, ou se falta a segunda leitura. Falta conferir no Windows em que momento o jogo escreve esse arquivo: se for só ao fechar, o aviso some mais tarde, nunca errado.

## Mapas

Só no endgame, por personagem (`src/main/poe2/live/map-runs.ts`):

- **O mesmo mapa** tem o mesmo código, nível e semente. Voltar pelo portal continua a contagem.
- **O tempo** é só o de dentro do mapa. Esconderijo, cidade e jogo fechado não contam. Se o jogo fechou no meio, vale até a última linha que ele escreveu.
- **As mortes** só são contadas quando o app sabe com certeza qual nome é o da pessoa. Senão, são "não informadas", nunca zero.
- **O mapa em que a pessoa está** ainda não aparece: só o que ela já deixou, nas últimas 12 horas.
- **Área à parte aberta de dentro do mapa** não é contada no tempo nem nas mortes dele.
- **Guardado** em `poe2-last-maps.json`, só no PC, no máximo 30, sem nome de ninguém e sem a hora das mortes. Desligar a leitura do jogo apaga o arquivo; pedir para o app esquecer a pessoa também limpa.
- **A IA** recebe os cinco últimos, só com nível da área, minutos e mortes, e só se a pessoa deixou a IA saber como ela está no jogo.
- **A linha em Jogando** não empurra nada. Em painel pequeno, como a 1093 por 614, não aparece. Desliga em Ajustes > Geral > Último mapa.

## Fotos

Com dados inventados, em [visual/leituras](visual/leituras): [a campanha se marcando](visual/leituras/campanha.webp), [o filtro errado](visual/leituras/filtro.webp), [o filtro que não carregou](visual/leituras/filtro-nao-carregou.webp) e [a linha do mapa](visual/leituras/mapa.webp).
