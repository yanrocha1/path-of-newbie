# Painel único por cima do jogo

F8 abre, F8 fecha. Uma janela só no lugar das duas da 0.16.1: o painel do F6 e a janela flutuante do F8. Este arquivo diz o que mudou de lugar, quanto pesa e o que falta provar no PC.

## Para onde foi cada função

### Da janela flutuante (F8 antigo)

| O que fazia                                         | Onde está agora                                                                                                              |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Mostrar o item copiado, com a resposta e o valor    | O valor fica em Itens. A resposta inteira está no cartão que aparece ao copiar, na busca do F9, em Jogando e na segunda tela |
| "Estou usando", para vestir o item copiado          | Itens, embaixo do último copiado, com desfazer e as joias. Continua também em Jogando e na segunda tela                      |
| Próximo ponto e "Já peguei"                         | Agora, com o recorte da árvore                                                                                               |
| Próxima etapa do leveling                           | Agora e Campanha                                                                                                             |
| O nível e o que mais falta na build, em uma linha   | **Saiu daqui.** Está em Jogando e na segunda tela                                                                            |
| Aviso de que a conta dos pontos pode estar errada   | Agora, junto do próximo ponto                                                                                                |
| Erro ao mandar uma pergunta à IA                    | **Saiu daqui.** A pergunta é escrita no app ou na segunda tela, e o aviso aparece lá                                         |
| Aviso de que outro programa tem a tecla             | Ajustes > Geral, na opção do painel                                                                                          |
| Última resposta da IA e o próximo passo que ela deu | **Saiu daqui.** É texto comprido demais. Está na conversa do app e na segunda tela                                           |
| Aviso de que a IA precisa da pessoa                 | Uma linha no painel, com "Abrir o app"                                                                                       |
| Aviso de build atualizada, ou de escolha a fazer    | Uma linha no painel                                                                                                          |
| Aviso de que o app não sabe quem joga, ou os pontos | Agora, com "Abrir o app"                                                                                                     |
| Perguntar sobre o item, pelo botão                  | **Saiu daqui.** Abria o app por cima do jogo. Está no app                                                                    |
| Procurar parecidos no site, pelo botão              | **Saiu daqui.** Está no app, e a busca por cima do jogo é o F9                                                               |
| Transparência                                       | Ajustes > Geral                                                                                                              |
| Deixar o clique passar para o jogo                  | **Saiu.** O painel precisa do mouse nas abas. O teclado nunca sai do jogo, e F8 tira o painel da frente                      |
| Mover e mudar o tamanho                             | Arrastar pelo alto e pelo canto de baixo. "Voltar à posição padrão" fica em Ajustes                                          |
| Botão de esconder, Esc e "Mostrar agora" em Ajustes | **Saiu.** É a mesma tecla que abre e fecha. Esc precisaria do teclado, que é do jogo                                         |
| Funcionar sem o jogo aberto                         | **Saiu.** Para ver fora do jogo há o app e a segunda tela                                                                    |

### Do painel do F6

| O que fazia                                      | Onde está agora                                                                          |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| Último item com o valor, a confiança e a idade   | Itens                                                                                    |
| Por que um item não tem valor                    | Itens                                                                                    |
| Aviso de que o valor é sem o ajuste da pessoa    | Itens                                                                                    |
| Copiados antes, do mais caro ao mais barato      | Itens, agora até doze, e a lista rola                                                    |
| Divine e Chaos em Exalted                        | No pé de todas as abas, com um Divine em Chaos e a hora do preço                         |
| Próximo ponto                                    | Agora e Árvore                                                                           |
| Escolher um de quatro cantos                     | **Saiu.** A pessoa arrasta para onde quiser. Quem tinha escolhido um canto continua nele |
| Dar lugar ao cartão do item copiado              | Igual                                                                                    |
| Clique que passava pelo painel e chegava ao jogo | **Saiu.** O painel tem abas, então o clique em cima dele é dele                          |

## Quem já tinha mudado alguma coisa

A tecla de fábrica agora é F8. Na primeira vez que a versão nova abre (`panel-saved.ts`):

- **Os dois ligados:** vale o que a pessoa mudou na janela do F8, porque é a tecla que fica. O que ela não mudou ali vem do F6.
- **Só o F6 ligado,** que é como o app vinha: a tecla e o canto do F6 valem primeiro. O que não foi mudado nele vem da janela antiga.
- **Só o F8 ligado:** valem a tecla, o lugar, o tamanho e a transparência dele. O resto vem do F6.
- **Os dois desligados:** o painel continua desligado, e as escolhas ficam guardadas.
- Quem não mudou nada fica com F8, no alto, à esquerda.
- O tamanho de fábrica da janela antiga não conta como escolha: a pessoa fica com o lugar e ganha o tamanho novo. A transparência de fábrica dela também não conta.
- Uma tecla igual à da busca (F9) não passa. A busca fica com ela. Se a busca já estava em F8, o painel fica em F6.
- **O F6 fica livre.** O app não o pega mais: a tecla volta para o jogo e para os outros programas. Quem quiser pode escolhê-lo de novo em Ajustes.

## Quanto pesa

Medido na nuvem, em Linux, com as páginas de verdade das duas versões abertas no Chromium, cada uma sozinha num navegador, sem placa de vídeo. Três rodadas, o valor do meio; a primeira foi antes do último corte de memória, que mudou pouco. **Não é o app inteiro nem o Windows:** serve para comparar uma janela com a outra. Os números do PC saem do passo 24.

| Janela aberta                       | Memória a mais que nada aberto | Processador para abrir | Parada   |
| ----------------------------------- | ------------------------------ | ---------------------- | -------- |
| F6 antigo                           | 75 MB                          | 0,3 s                  | até 0,1% |
| F8 antigo                           | 34 MB                          | 0,3 s                  | 0%       |
| Novo, Agora com etapa da campanha   | 39 MB                          | 0,3 s                  | até 0,1% |
| Novo, Atlas                         | 61 MB                          | 0,5 s                  | 0,1%     |
| Novo, Itens                         | 107 MB                         | 0,4 s                  | 0%       |
| Novo, Agora com o recorte da árvore | 189 MB                         | 1,3 s                  | 0,1%     |
| Novo, Árvore                        | 165 MB                         | 1,8 s                  | 0,1%     |

- **Com a árvore à vista, pesa mais: uns 115 MB além do F6.** Cerca de metade são os ícones do jogo e metade são os pontos da árvore. Sem ponto para gastar e sem abrir Árvore, a árvore não é lida.
- Itens variou de 45 a 109 MB entre as rodadas. As outras linhas variaram pouco, menos Agora com etapa, que teve uma rodada de 99 MB.
- **Fechado, não sobra janela.** Ela é destruída na hora. A do F6 podia ficar escondida por até três minutos.
- Fechado, só roda o olhar de qual programa está na frente, quatro vezes por segundo, que já existia para o F6.
- Para pesar menos, o painel não abre o desenho de fundo dos grupos da árvore (27 MB) e lê a árvore uma vez só.
- **Não medido aqui:** o que a janela principal do app gasta a mais para alimentar o painel aberto, e a placa de vídeo.

## Já provado em Windows

Sobre um jogo de mentira, no Windows Server 2022 e no 2025 (`.github/workflows/clique-na-busca.yml`), com o app atrás do jogo, minimizado e na bandeja, e com a busca aberta em seguida:

- abrir o painel deixa o jogo na frente, e a tecla apertada cai no jogo;
- o painel recebe o clique, a janela principal do app não sobe, e a tecla seguinte continua caindo no jogo.

## O que falta provar no PC

Com o jogo aberto em "Janela sem borda". Leva uns trinta minutos.

**Regras**

- Use uma **cópia** dos dados do app e nunca mande foto com nome de conta ou de personagem.
- Marque cada passo com **passou**, **falhou** ou **não deu**.

### Abrir e fechar

1. Com o jogo na frente, aperte F8. O painel abre no alto, à esquerda, sem piscar. F8 de novo fecha.
2. F8 também é a tecla de foto do jogo. Veja se o jogo ainda tira foto ao abrir o painel. Se incomodar, troque a tecla em Ajustes, que avisam disso. Aperte também F6: nada do app abre.
3. Com ele aberto, ande e use habilidades pelo teclado. O personagem responde como sempre.
4. Clique em cada aba e, sem clicar no jogo, ande e use uma habilidade de novo. O teclado continua no jogo, e a janela principal do app não aparece.
5. Repita o passo 4 com o app minimizado e com ele só na bandeja.
6. Alt+Tab: o painel não está na lista, some na hora e não volta sozinho.
7. Vá para o navegador e aperte F8: o painel não abre.
8. Com ele aberto, encerre o app pelo Gerenciador de Tarefas. O painel some junto.

### Agora

9. Suba de nível na campanha e abra: aparece o recorte da árvore com o próximo ponto, o caminho e o que ele dá.
10. Pegue o ponto no jogo. O painel muda sozinho. Se não mudar, aperte "Já peguei".
11. Sem ponto para gastar, aparece a próxima etapa. Antes de um bônus permanente, é ele que aparece.
12. Com um personagem no endgame, aparece o próximo ponto do Atlas, e a aba é Atlas, não Campanha.

### As outras abas

13. No endgame, com um ponto da árvore para gastar, Agora mostra a árvore grande e o próximo ponto do Atlas em uma linha embaixo. Clique nela: abre a aba Atlas. Depois, em Árvore, arraste e use a roda do mouse. O mapa anda liso, e as cores dos conjuntos são as do app.
14. Copie quatro itens com valor. Em Itens, os anteriores ficam do mais caro ao mais barato.
15. Copie uma peça e aperte "Estou usando". Confira em Jogando que ela foi para o lugar certo. Desfaça.
16. Compare as cotações do pé com as do app. Deixe o painel aberto quando o preço do dia mudar: ele muda sozinho.
17. Com o painel aberto, copie um item. O cartão aparece ao lado e os dois não se cobrem.
18. Com o painel aberto, aperte F9: a busca abre e o painel fecha.

### Lugar e Ajustes

19. Mova pelo alto e mude o tamanho pelo canto. Feche, abra, e depois reinicie o app: o lugar fica.
20. Repita em 1080p, 1440p e tela larga, e com a escala do Windows em 125% ou 150%.
21. Em Ajustes > Geral há um painel só. Troque a tecla, mude a transparência e volte à posição padrão.
22. Atualize uma cópia de dados da 0.16.1 em que você tinha mudado a tecla ou o lugar. A escolha continua.
23. Desligue o painel: F8 volta a ser só do jogo.

### Peso

24. No Gerenciador de Tarefas, anote memória e processador do app com o painel fechado, aberto um minuto em Agora, um minuto em Árvore e fechado de novo por um minuto. No fim, a memória volta para perto do começo.
25. Jogue quinze minutos abrindo e fechando. Veja os quadros por segundo com ele aberto e fechado.
