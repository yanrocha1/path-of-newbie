# Preços dos itens únicos de Path of Exile 2

Duas vezes por dia, o GitHub roda este programa, que busca os preços dos únicos da liga atual, confere e grava **um arquivo pequeno** num gist. O app lê só esse arquivo e nunca fala com a fonte. O formato está em [CONTRATO.md](CONTRATO.md); por que um gist, em [PUBLICAR.md](PUBLICAR.md).

A rotina é `.github/workflows/precos.yml`. **Ela só roda no repositório que tem a variável `PRECOS_GIST`.** Sem a variável, o trabalho é pulado, sem erro. Quem copia o projeto não precisa fazer nada.

O contato nos pedidos é uma página no GitHub; nunca e-mail nem nome.

## Para ligar

Só quem cuida do projeto:

1. Crie um gist secreto com um arquivo qualquer, como `leia.txt`, sem `unicos.json`.
2. Crie uma chave do GitHub que só mexa em gists e guarde como segredo `PRECOS_GIST_CHAVE` do repositório. **Ela nunca vai para o código, uma issue ou uma IA.**
3. Grave o código do gist na variável `PRECOS_GIST`. É o botão de ligar: apagar a variável desliga.
4. Rode à mão com **liberar** marcado, só na primeira vez, e compare uns dez preços com o site.
5. Ponha o endereço do arquivo no app, em `PRICES_FILE_URL`.

A chave alcança todos os gists da conta, e quem pode gravar no repositório consegue usá-la numa rotina. Se vazar, apague em <https://github.com/settings/personal-access-tokens>.

Falha manda e-mail do GitHub a cada execução, até se resolver. Quando a chave vencer, o passo "Gravar no gist" diz isso.

## O config.json

| Campo                          | O que pôr                                                                                                                                                                                                                  |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `contato`                      | Uma página `https` de quem cuida do projeto                                                                                                                                                                                |
| `regrasConferidasEm`           | O dia em que a pessoa leu as regras da fonte, como `2030-01-31`                                                                                                                                                            |
| `liga`                         | O nome da liga, como a fonte escreve                                                                                                                                                                                       |
| `horasEntreColetas`            | O mesmo intervalo da agenda da rotina. Define até quando o arquivo vale                                                                                                                                                    |
| `fonte.ligas`                  | O endereço da lista de ligas e o campo do nome. Se a nossa sair da lista, nada muda no arquivo; se outra passar à frente, vem um aviso                                                                                     |
| `fonte.pedidos`                | Um ou mais endereços `https`. `{liga}` vira o nome da liga                                                                                                                                                                 |
| `fonte.campos`                 | O caminho de cada dado na resposta, com pontos: `dados.linhas`. `lista` parte da resposta inteira, e `liga` também; os outros partem de cada item. `liga` é o único que pode ficar vazio                                   |
| `fonte.moedaFixa`              | `chaos`, `exalted` ou `divine`, se todos os valores usam a mesma. Aí `campos.moeda` fica vazio                                                                                                                             |
| `fonte.campos.moedaDaResposta` | Se a moeda vem uma vez por resposta, e não em cada item                                                                                                                                                                    |
| `fonte.campos.cambio`          | Onde estão as taxas: quantas de cada moeda compram uma da principal                                                                                                                                                        |
| `fonte.moedas`                 | Se cada item diz a sua: de qual código da fonte para qual das nossas, como `{"dv": "divine"}`                                                                                                                              |
| `limites`                      | As travas contra número suspeito. Já vêm preenchidas com um palpite: reveja depois de uns dias. Pode mudar à vontade: os testes usam limites próprios. Só não ponha zero em `minimoDeItens`: deixaria sair uma lista vazia |

## O que o programa faz sozinho

- **Fonte fora do ar, vazia ou diferente:** os preços e a hora do arquivo ficam iguais. Só o `estado` muda, e a próxima execução tenta de novo.
- **Fonte diz "pedidos demais":** espera o tempo que ela pedir, ou um dia se não disser. Nem rodar à mão fura a espera. Mais de uma semana, para.
- **Fonte proíbe (401, 403 ou 451):** para, e só volta quando uma pessoa rodar à mão.
- **Preço que salta mais de 5 vezes:** sai do arquivo. Só volta se voltar ao normal, ou depois de 6 leituras seguidas com um salto parecido.
- **Muitos saltos ou sumiços de uma vez:** recusa tudo e espera uma pessoa conferir e rodar com **liberar**.
- **Menos de 3 anúncios, ou o mesmo item duas vezes:** fica sem preço. De 3 a 9, sai marcado como incerto.
- **Câmbio ausente, que não combina entre as respostas ou que dobra de uma hora para outra:** recusa tudo.
- **Pedidos:** um por vez, com pausa de 5 segundos, sem repetir. Guarda a resposta o tempo que a fonte pedir, até um dia.

## Como saber se parou

Abra o arquivo publicado: `coletadoEm` é a hora dos preços, e `estado` diz se está `certo`, `falhou`, `esperando` ou `parado`, e por quê. Se `coletadoEm` tem mais de dois dias e o `estado` diz `certo`, a agenda do GitHub parou: **Actions > Preços > Enable workflow**. O app também mostra "Sem preço recente" depois de 48 horas.

## De vez em quando

- **Coleta parada por proibição:** descubra o motivo com a fonte e resolva. Só então **Run workflow**, sem marcar **liberar**.
- **Liga nova:** troque `liga`, e os endereços se a liga estiver neles. Depois, rode com **liberar** e compare uns dez preços. Até lá, o arquivo continua com a liga velha. Se `campos.liga` está vazio, o programa não tem como perceber um endereço da liga errada: confira com mais cuidado.
- **Depois de 60 dias sem atividade:** num repositório público, o GitHub desliga a agenda. Veja se ela continua ligada.
