# Contagem

Responde três perguntas do dono: quantos baixaram, quantos usam por dia, semana e mês, e quantos estão com o app aberto agora. É um Cloudflare Worker pequeno, fora do pacote do app e separado do `relatos`. **Ainda não foi publicado**: enquanto `src/shared/poe2/count/count-address.json` estiver vazio, o app não manda nada e não mostra nada sobre isso.

| Arquivo                    | O que é                                                              |
| -------------------------- | -------------------------------------------------------------------- |
| `servico.ts`, `receber.ts` | O serviço: recebe os avisos e responde os números a quem tem a chave |
| `contar.ts`                | A conta, um aviso de cada vez, e a limpeza de cada dia               |
| `wrangler.toml`            | A configuração, sem número de conta nem chave                        |
| `chave.ts`, `dono.ts`      | Sorteiam a chave do dono e a guardam fora do projeto                 |
| `numeros.ts`               | Mostra os três números                                               |

## Publicar (só quem cuida do projeto, com a conta dele)

Precisa do Node 22.19 ou mais novo. Dentro da pasta `contagem`:

1. `npm install`
2. `npx wrangler login`
3. No painel da Cloudflare, veja se a conta está no plano **gratuito** do Workers. No gratuito, passar da cota faz o serviço recusar; no pago, vira cobrança.
4. `npx wrangler deployments list --name contagem-path-of-newbie`. Tem de dizer que não existe. Se existir, pare: publicar escreveria por cima.
5. `npm run publicar`. No fim aparece o endereço, que termina em `workers.dev`. O programa pode escrever um `id` no `wrangler.toml`: não mande essa linha para o repositório.
6. `npm run chave`. Sorteia a chave, entrega à Cloudflare e guarda em `%APPDATA%\path-of-newbie-contagem\chave.txt`. Ela não aparece na tela nem no projeto. Rodar de novo troca a chave.
7. `npm run numeros` ainda diz que o serviço não foi publicado. Escreva o endereço com `/aberto` no fim em `src/shared/poe2/count/count-address.json`: `{"address": "https://…workers.dev/aberto"}`. Rode de novo: tem de mostrar zeros.
8. Mande só esse arquivo para o repositório. A versão seguinte do app passa a avisar as pessoas e a contar.

Para experimentar sem conta: `npm run chave -- --local`, `npm run experimentar` e, em outra janela, `npm run numeros -- --local`.

## Ver os números

`npm run numeros`, dentro da pasta `contagem`. Em outro PC, copie o arquivo da chave para o mesmo lugar ou ponha a chave em `CONTAGEM_CHAVE`.

- **Baixaram** vem do GitHub, por versão, sem chave. Quem atualiza ou baixa duas vezes conta de novo.
- **Usam** é o número de instalações diferentes hoje, nos últimos 7 dias e nos últimos 30. Uma pessoa com dois PCs conta duas vezes, e quem desligou não conta. Desligar e ligar de novo sorteia outro número, que conta como mais uma.
- **Aberto agora** é quem avisou há menos de 20 minutos (65 quando o serviço pediu calma). Quem fechou o app ainda aparece até esse prazo.
- O dia vira à meia-noite de Brasília. O começo não tem histórico: "30 dias" só fica completo depois de 30 dias.

## O que chega e o que fica

Chega `{"id": "número sorteado", "version": "0.0.0"}`. Um campo a mais e o serviço recusa.

| O quê                                     | Onde                                     | Até quando                     |
| ----------------------------------------- | ---------------------------------------- | ------------------------------ |
| Número sorteado, versão e "aberto até"    | No serviço                               | 2h do dia seguinte             |
| Lista dos números de um dia, sem a versão | Em outro armazém (KV), que apaga sozinho | 30 dias depois do dia          |
| Totais de cada dia                        | No serviço                               | Ficam                          |
| Endereço de internet                      | Só na memória, para os limites           | A hora vira ou o serviço dorme |

A lista muda de armazém porque a Cloudflare consegue trazer de volta, por 30 dias, o que um Durable Object apagou. Assim, nem por esse caminho sobra um número com mais de 32 dias. O prometido é 35.

O serviço não escreve registro nenhum, e os registros da Cloudflare estão desligados no `wrangler.toml`. Para entregar o pedido, a Cloudflare vê o endereço de internet, como em qualquer site. Não ligue os registros no painel.

## Limites

| Limite                                      | Quanto |
| ------------------------------------------- | ------ |
| Avisos de um endereço de internet, por hora | 120    |
| Números novos de um endereço, por hora      | 20     |
| Avisos de todos por hora, até pedir calma   | 2.000  |
| Avisos de todos por hora, até recusar       | 3.000  |
| Números diferentes por dia                  | 10.000 |

Passou de 2.000 numa hora, o serviço pede aos apps que avisem de hora em hora. Os limites por hora moram na memória e recomeçam se o serviço dormir.

Com o dia inteiro no limite e 10 mil números inventados, são perto de 92 mil linhas gravadas, dentro das 100 mil grátis.

**O que isso não impede:** alguém com paciência e muitos endereços pode inventar números ou gastar a cota do dia. Trate um salto estranho como suspeito, não como gente nova. O app não sente nada disso.

## A conta da cota grátis

Conta feita por um teste (`src/main/poe2/count/count-service.test.ts`) com **mil pessoas de app aberto 24 horas**, o pior caso:

| Cota grátis por dia       | Limite    | Mil pessoas, 24 horas                             | Mil pessoas, 5 horas (conta de cabeça) |
| ------------------------- | --------- | ------------------------------------------------- | -------------------------------------- |
| Pedidos ao serviço        | 100.000   | 60.000                                            | cerca de 21.000                        |
| Pedidos ao Durable Object | 100.000   | 60.000                                            | cerca de 21.000                        |
| Linhas gravadas           | 100.000   | 62.005                                            | cerca de 23.000                        |
| Linhas lidas              | 5 milhões | 64.001                                            | cerca de 25.000                        |
| Gravações no KV           | 1.000     | 1                                                 | 1                                      |
| Leituras no KV            | 100.000   | 29 ao fechar o dia, e 29 a cada `npm run numeros` | igual                                  |

O tempo ligado do Durable Object também tem cota, e a Cloudflare não o cobra enquanto ele está parado e pode dormir.

A cota é da conta inteira, dividida com o `relatos`, que gasta pouco. No pior caso ainda sobram 40 mil pedidos.

## Se der errado

- Serviço fora ou cota gasta: o app segue calado e tenta de novo em 15, depois 30, depois 60 minutos.
- Para fechar a porta sem apagar nada: `POR_HORA = "0"` no `wrangler.toml` e `npm run publicar`.
- Para trocar a chave: `npm run chave`.

## Apagar tudo

Não tem volta. Dentro da pasta `contagem`:

1. `npx wrangler delete` apaga o serviço e os totais.
2. `npx wrangler kv namespace list` mostra os armazéns. Apague só o que tem `contagem` e `dias` no nome: `npx wrangler kv namespace delete --namespace-id <o id dele>`. Não apague o dos relatos.
3. `git restore wrangler.toml` tira o `id` antigo.

## O que falta provar

- Rodou no simulador da Cloudflare, neste projeto, e nos testes. **Nada foi publicado**, então falta ver no ar: a criação do KV sozinha na primeira publicação, a limpeza das 2h e o gasto real de linhas.
- O armazém apaga sozinho no prazo pedido, segundo a Cloudflare. Pode demorar um pouco além dele; por isso o prazo é de 30 dias, e a promessa, de 35.
