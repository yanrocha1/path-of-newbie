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
