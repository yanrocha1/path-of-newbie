# Preços dos itens únicos de Path of Exile 2

Mais ou menos a cada 30 minutos, o GitHub roda este programa, que busca os preços da liga atual, confere e grava **um arquivo pequeno** no ramo `precos-no-ar` deste repositório. O app lê só esse arquivo e nunca fala com a fonte. O formato está em [CONTRATO.md](CONTRATO.md); por que um ramo, em [PUBLICAR.md](PUBLICAR.md).

A rotina é `.github/workflows/precos.yml`. **Ela só roda em `yanrocha1/path-of-newbie`.** Numa cópia do projeto, o trabalho é pulado, sem erro. Quem copia não precisa fazer nada.

**Não há chave nem segredo.** Quem grava é o `GITHUB_TOKEN`, que o GitHub cria para cada rodada e apaga no fim. Só os passos que leem e gravam o ramo o recebem; o que fala com a fonte, não. O ramo tem sempre um commit só, assinado pelo robô do GitHub Actions.

O contato nos pedidos é uma página no GitHub; nunca e-mail nem nome.

## A corrente

A agenda do GitHub atrasa e pula rodadas. Por isso cada rodada chama a próxima:

1. O trabalho `precos` coleta e grava.
2. Com sucesso ou não, o trabalho `proxima` espera 30 minutos no environment `espera-dos-precos`. A espera não ocupa máquina nem é cobrada, e não cria registro de deployment.
3. Depois da espera, o `corrente.mjs` chama a rotina de novo com o `GITHUB_TOKEN`.

A agenda continua só para religar a corrente se ela parar. O que a mantém certa:

- **Uma corrente só:** a rodada mais nova toma o lugar da que esperava, e esta aparece como cancelada, sem problema. Além disso, antes de chamar, o programa vê se há uma rodada mais nova em andamento; se há, só ela continua.
- **Nunca sem espera:** se a coleta acabou há menos de 25 minutos, o programa não chama a próxima, e a rodada fica vermelha. É o que acontece se o environment não tiver a espera.
- **Falha da fonte:** nenhuma rodada automática pede de novo antes de 20 minutos, venha da corrente ou da agenda.
- **Proibição da fonte:** uma rodada da corrente não conta como "à mão". A coleta continua parada até uma pessoa rodar.

Rodar à mão coleta na hora, sem esperar a corrente, e recomeça os 30 minutos.

### O environment

Crie **antes** de juntar na `main`, em **Settings > Environments > New environment**:

| Ajuste                                                     | Valor                                              |
| ---------------------------------------------------------- | -------------------------------------------------- |
| Nome                                                       | `espera-dos-precos`                                |
| Required reviewers                                         | Desmarcado                                         |
| Wait timer                                                 | Marcado, `30` minutos                              |
| Allow administrators to bypass configured protection rules | Desmarcado                                         |
| Deployment branches and tags                               | **Selected branches and tags**, com a regra `main` |
| Regras de outros apps, segredos e variáveis                | Nenhum                                             |

Depois de marcar, aperte **Save protection rules**.

## Para ligar

Crie o environment, junte na `main` e rode uma vez: **Actions > Preços > Run workflow**, sem marcar nada. A primeira rodada cria o ramo e compara os preços com os do gist que era usado antes (`PRECOS_ANTIGO`, na rotina), então ninguém precisa liberar nada. Para desligar: **Actions > Preços > Disable workflow**, e cancele a rodada que estiver esperando. Só cancelar para a corrente até a agenda religar.

Se a organização ou a conta proibir o `GITHUB_TOKEN` de gravar, ou se uma regra de ramos cobrir o `precos-no-ar`, o passo "Gravar no ramo" falha e diz o número da resposta.

**E-mails:** uma falha sozinha fica só no `estado` do arquivo. Na terceira seguida, a execução fica vermelha e o GitHub manda e-mail; se continuar, manda outro a cada 12 horas. Proibição da fonte e rodada à mão avisam na hora. Se for o GitHub que falhar ao ler ou gravar o ramo, a execução fica vermelha na hora, porque aí não há onde contar.

## O config.json

| Campo                          | O que pôr                                                                                                                                                                                                                                                                   |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `contato`                      | Uma página `https` de quem cuida do projeto                                                                                                                                                                                                                                 |
| `regrasConferidasEm`           | O dia em que a pessoa leu as regras da fonte, como `2030-01-31`                                                                                                                                                                                                             |
| `liga`                         | O nome da liga, como a fonte escreve                                                                                                                                                                                                                                        |
| `horasEntreColetas`            | O mesmo intervalo da agenda e da espera, em horas. Define até quando o arquivo vale                                                                                                                                                                                         |
| `fonte.ligas`                  | O endereço da lista de ligas e o campo do nome. Se a nossa sair da lista, nada muda no arquivo; se outra passar à frente, vem um aviso                                                                                                                                      |
| `fonte.pedidos`                | Um ou mais endereços `https`. `{liga}` vira o nome da liga                                                                                                                                                                                                                  |
| `fonte.campos`                 | O caminho de cada dado na resposta, com pontos: `dados.linhas`. `lista` parte da resposta inteira, e `liga` também; os outros partem de cada item. `liga` é o único que pode ficar vazio                                                                                    |
| `fonte.moedaFixa`              | `chaos`, `exalted` ou `divine`, se todos os valores usam a mesma. Aí `campos.moeda` fica vazio                                                                                                                                                                              |
| `fonte.campos.moedaDaResposta` | Se a moeda vem uma vez por resposta, e não em cada item                                                                                                                                                                                                                     |
| `fonte.campos.cambio`          | Onde estão as taxas: quantas de cada moeda compram uma da principal                                                                                                                                                                                                         |
| `fonte.moedas`                 | Se cada item diz a sua: de qual código da fonte para qual das nossas, como `{"dv": "divine"}`                                                                                                                                                                               |
| `limites`                      | As travas contra número suspeito. Já vêm preenchidas com um palpite: reveja depois de uns dias. Pode mudar à vontade: os testes usam limites próprios. Só não ponha zero em `minimoDeItens`: deixaria sair uma lista vazia. Os saltos são contados em 12 horas: veja abaixo |

## O que o programa faz sozinho

- **Fonte fora do ar, vazia ou diferente:** os preços e a hora do arquivo ficam iguais. Só o `estado` muda, e a próxima rodada tenta de novo, nunca antes de 20 minutos. Rodar à mão tenta na hora.
- **Fonte diz "pedidos demais":** espera o tempo que ela pedir, ou um dia se não disser. Nem rodar à mão fura a espera. Mais de uma semana, para.
- **Fonte proíbe (401, 403 ou 451):** para, e só volta quando uma pessoa rodar à mão.
- **Preço que salta mais de 5 vezes:** sai do arquivo. Só volta se voltar ao normal, ou depois de 6 contagens seguidas, uma a cada 12 horas, com um salto parecido: uns dois dias e meio.
- **Moeda, runa e outros de pilha que saltam mais de 5 vezes:** saem por 12 horas. Se o preço novo durar, entra.
- **Muitos saltos ou sumiços de uma vez:** recusa tudo e espera uma pessoa conferir e rodar com **liberar**.
- **Menos de 3 anúncios, ou o mesmo item duas vezes:** fica sem preço. De 3 a 9, sai marcado como incerto.
- **Câmbio ausente, que não combina entre as respostas ou que dobra em 12 horas:** recusa tudo.
- **Pedidos:** um por vez, com pausa de 5 segundos, sem repetir. São uns 20 por rodada. Guarda a resposta o tempo que a fonte pedir, até um dia, e nunca pede antes de 20 minutos; a fonte pede 10.

## A medida das 12 horas

As travas foram pensadas para duas coletas por dia. Com uma a cada meia hora, comparar com a última leitura deixaria um preço falso subir aos poucos, 4 vezes por rodada. Por isso o arquivo guarda uma `referencia`: os preços de até 12 horas atrás. Toda rodada é comparada com ela, e ela só é trocada a cada 12 horas (`horasEntreComparacoes`). Assim cada trava cobre o mesmo tempo de antes.

`leiturasParaAceitarMudanca` conta essas trocas, e não as rodadas. Uma leitura normal no meio zera a conta. Item novo entra na referência na hora em que aparece.

## Como saber se parou

Abra o [arquivo publicado](https://github.com/yanrocha1/path-of-newbie/blob/precos-no-ar/unicos.json): `coletadoEm` é a hora dos preços, e `estado` diz se está `certo`, `falhou`, `esperando` ou `parado`, e por quê. Se `coletadoEm` tem mais de dois dias e o `estado` diz `certo`, a corrente e a agenda pararam: **Actions > Preços**, **Enable workflow** se aparecer, e **Run workflow**. O app também mostra "Sem preço recente" depois de 48 horas.

## De vez em quando

- **Coleta parada por proibição:** descubra o motivo com a fonte e resolva. Só então **Run workflow**, sem marcar **liberar**.
- **Liga nova:** troque `liga`, e os endereços se a liga estiver neles. Depois, rode com **liberar** e compare uns dez preços. Até lá, o arquivo continua com a liga velha. Se `campos.liga` está vazio, o programa não tem como perceber um endereço da liga errada: confira com mais cuidado.
- **Depois de 60 dias sem atividade:** num repositório público, o GitHub desliga a agenda. Se a corrente parar depois disso, nada a religa. Não conte com o commit do robô como atividade. Veja se ela continua ligada.
