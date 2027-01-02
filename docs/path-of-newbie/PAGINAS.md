# Documentos: como estão ligados à IA

O desenho está ligado à IA. **Falta provar no Windows com uma IA de verdade**; tudo aqui foi provado com IAs de mentira.

## O que a IA recebe

Uma ferramenta, `documents`, na mesma lista das outras (`app-tool-list.ts`) para todas as IAs. Não pede autorização: só mexe na pasta do próprio app.

| Ação     | Campos                 | Resposta                                                         |
| -------- | ---------------------- | ---------------------------------------------------------------- |
| `list`   | nenhum                 | id, título, assunto e data de cada um, e **como escrever**       |
| `read`   | `id`                   | o texto como a IA o escreveu                                     |
| `write`  | `text`, `id?`, `more?` | o id, as partes que já existem e o que o conferidor não entendeu |
| `remove` | `id`                   | feito; a pessoa tem um minuto de Desfazer                        |

- **Pouco peso:** toda conversa carrega só a descrição da ferramenta, com 724 letras (uns 180 tokens) de 28,3 mil das ferramentas todas. As regras de escrita, com o modelo (2,4 mil letras, uns 600 tokens; antes eram 1,2 mil), só vão na primeira chamada ou quando a IA erra (`how-to-write.ts`).
- **Quando não usar:** a descrição diz, em uma frase, que build, árvore, Leveling e caminho do Atlas têm as ferramentas deles.
- **Partes:** `more: true` avisa que ainda vem mais. O plano antigo pedia uma marca no fim (`isLast`), e uma IA fraca que esquecesse dela faria um guia inteiro aparecer como parado.
- **Atualizar em vez de repetir:** com `id`, só entram as abas ou peças que vieram; o título, a versão e as fontes ficam (`join-document.ts`). Sem `id` e com um título que já existe, o app devolve o id; se a IA insistir, ele atualiza aquele. Nunca nasce um segundo igual.
- **Mensagem que cita um documento:** o app entrega à IA, junto com ela, o id e se parou no meio. Só essa mensagem paga por isso.
- **Apagar só a pedido:** vale só o que a pessoa digitou na última mensagem, sem aspas, citação nem código, e na dúvida o app recusa (`asked-of-documents.ts`).
- **Excluído não volta:** fica só o id e uma marca do título. O mesmo título só nasce de novo se a pessoa pedir.

## Uma página só

As partes (`[aba]`) ficam uma embaixo da outra. O menu do alto fica à vista, leva até cada uma e acende a parte em que a pessoa está (`DocumentMenu.tsx`). Uma página sem partes ganha o menu dos próprios títulos, a partir de três. Um guia antigo não muda uma letra: só o desenho é outro. Com mais de sete partes a página abre inteira, e a IA recebe o aviso para juntar algumas.

No arquivo baixado o menu é feito de links, e acende só com estilo, sem código. Um navegador que não conhece isso (Firefox, por ora) leva até a parte e não acende o nome.

## Imagens

A IA escreve `imagem: nome | legenda` embaixo de `[pagina]`, `[aba]`, de uma peça ou de uma linha com traço. Nunca um endereço (`document-picture.ts`).

| O que ela escreve                | De onde vem                                                                                                     |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| o nome de um item, gema ou único | da PoE2 Wiki, que tem o desenho maior, ou do site do jogo; gema, só do site do jogo ou do endereço já conhecido |
| `wiki Arquivo.png`               | da pasta de imagens da PoE2 Wiki; PNG, JPEG ou WebP de até 4 MB                                                 |
| `pintura Lich`                   | nossa: uma das 37 classes, `atlas`, `forja` ou `estrada`                                                        |
| `anexo 1`                        | a foto que a pessoa anexou naquela conversa, redesenhada pequena e guardada dentro do próprio documento         |

- **O caminho é o mesmo das [imagens do jogo](IMAGENS-DO-JOGO.md):** quem busca é o processo principal, só nos dois endereços permitidos, quando aparece na tela, uma vez, e fica no PC. Da wiki o app recebe só o nome do arquivo, e a pasta sai de uma conta sobre o nome.
- **Nada maior do que é.** Um item pequeno fica do tamanho dele, sobre uma placa de couro justa. A que não existe, ou chega quebrada, sai com o lugar dela.
- **As fotos da prova usam imagens reais.** `node config/scripts/poe2/fotos-dos-guias.mjs`, num PC com internet, busca cada uma pelo caminho do app, fotografa os guias e diz o que não veio. Não abre janela. Desligar as imagens do jogo nos ajustes vale aqui também.
- **Sem spoilers**, uma imagem da wiki só aparece se o nome do arquivo provar o que é: um item que o app conhece, ou só palavras de mecânica. Na dúvida, não aparece, e nem é buscada; nome de lugar, de pessoa ou de missão nunca passa. Um item escondido que a pessoa abre mostra também a imagem dele. Uma foto da pessoa com um nome entre `||` na legenda também some.
- **O que não é imagem volta a ser texto.** "Imagem: o mapa fica escuro", de um guia antigo, aparece inteiro e no lugar dele. Um pedido recusado, ou que não chegou, deixa a legenda.
- **Jeitos errados que valem:** `[imagem] nome | legenda`, `[imagem: nome | legenda]`, `![legenda](nome)` e a linha com traço que começa com `imagem:`.
- **No arquivo baixado**, uma foto maior que 960 por 540 é reduzida antes de entrar, e a mesma imagem entra uma vez só (`file/file-pictures.ts`).
- **Gema** usa o desenho de 88 pontos das tabelas quando o app tem um; sem ele, o do site do jogo, no tamanho dele.
- **A foto anexada** só entra pela conversa em que foi entregue. Vai com o documento para as cópias de segurança e some com ele.
- **Imagem feita pela IA:** hoje nenhuma IA faz imagem dentro do app, porque isso está desligado no Codex e no OpenCode. Uma feita fora entra como anexo.
- **O arquivo baixado leva as imagens dentro dele**, com o crédito. Antes levava só os nossos símbolos.

## Sem spoilers

O texto é sempre guardado com os nomes da história entre `||`, e o app marca sozinho os da campanha que a IA esquecer (`hide-story.ts`). Por isso ligar ou desligar a regra muda na hora a lista, o cartão, a página e o arquivo, também nos guardados antes. Nomes do Atlas só são escondidos se a IA os marcar. O nome do arquivo baixado nunca leva um spoiler.

## Onde ficam

- **Um arquivo por documento** em `poe2-documents/`, na pasta de dados, gravado inteiro ou nada pelo processo principal, uma escrita de cada vez. Arquivo estragado fica onde está e os outros abrem; o que uma versão nova escrever a mais em um arquivo é mantido.
- **Dentro das cópias de segurança.** Apagar de vez tira também das cópias.
- **Limite:** 100 documentos de até 120 mil letras. No limite a pessoa escolhe o que sai; o app nunca apaga sozinho.
- **"Esquecer o que escrevi sobre mim"** apaga os documentos, também das cópias. "Apagar todas as conversas" não mexe neles, e o cartão some com a conversa. O que foi baixado é da pessoa e fica.
- **O lugar onde a pessoa parou** em cada um só dura até fechar o app.

## Quando para no meio

Parar, limite, erro ou app fechado: fica o que chegou, com "Parou no meio" e o botão **Continuar**, que já manda a mensagem. Também conta como parado o que veio com `more` e não terminou, e o texto que acaba no meio de uma linha.

## O que só o Windows com uma IA de verdade prova

1. Se cada IA escolhe a ferramenta sozinha, e não a usa no lugar das telas do app.
2. Se uma IA grátis segue o formato e continua de onde parou.
3. A janela do Windows que pergunta onde salvar.
4. As imagens da PoE2 Wiki e do site do jogo chegando de verdade, e o tamanho delas.

## Abrir um HTML que a pessoa já tem

**Não vale agora.** É código de outra pessoa dentro do app, e o visual não seria o nosso. O caminho melhor já existe: anexar o arquivo na conversa e pedir "monte isto como documento". Se um dia for preciso, só em uma janela isolada, sem código, sem internet e sem acesso ao app.
