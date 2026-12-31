# IA para quem não paga nenhuma

Levantado em 24/12/2026. **Recomendação: OpenCode sem conta**, que já responde dentro do app. Depois dele, o ChatGPT: a conta grátis pode servir, mas ninguém entrou numa de verdade ainda.

## De onde veio cada coisa

A máquina da pesquisa não abria `opencode.ai`, `antigravity.google`, `ai.google.dev`, `developers.openai.com` nem `chatgpt.com`. A parte do OpenCode sem conta foi lida e provada depois, num PC com Windows. Então há três níveis de certeza:

- **[provado]**: funcionou com o programa oficial, sem conta.
- **[lido]**: abri a página oficial da empresa ou o arquivo dela no GitHub.
- **[busca]**: vi só o trecho da página oficial que a busca mostrou. Abra o link antes de decidir algo sério.

O que não apareceu em nenhum deles está como **não confirmado**.

## Comparação

|                             | ChatGPT grátis (Codex)                                                                                               | Antigravity (Google)                                                                                                                | OpenCode com conta                                                                                                        | Chave do Google AI Studio no OpenCode                                                                      | OpenRouter grátis                           |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| Vale no Brasil              | Sim [busca][1]                                                                                                       | Não confirmado                                                                                                                      | Não confirmado                                                                                                            | Sim [busca][2], mas há [relatos][3] de projeto brasileiro sem o plano grátis                               | Não confirmado                              |
| Precisa de cartão           | Não achei exigência; o plano é [aberto a quem cria conta][4] [busca]                                                 | Não confirmado                                                                                                                      | O guia pede para [cadastrar a cobrança][5] [lido]                                                                         | Não: a conta [começa no plano grátis][6] [busca]                                                           | Não, segundo [a própria empresa][7] [busca] |
| Limite de hoje              | Existe, [sem número publicado][8] [busca]                                                                            | "Cota significativa", [sem número][9] [busca]                                                                                       | Existe um [limite diário][10] em alguns modelos [busca]; número não confirmado                                            | Por projeto e por modelo; o número do modelo que usaríamos: não confirmado                                 | [20 por minuto e 50 por dia][11] [busca]    |
| Quando renova               | Não confirmado; o app mostra a data que o Codex informar                                                             | [Por semana][9] [busca]                                                                                                             | Não confirmado                                                                                                            | [Meia-noite no horário do Pacífico][12] [busca]                                                            | [Meia-noite UTC][11] [busca]                |
| Pode num app como o nosso   | Sim para app local, **não** para app comercial ou hospedado ([Codex App Server][13]) [busca]. Veja a ressalva abaixo | **Sim, com o programa oficial sem mudança** ([perguntas oficiais][26], lidas em 27/12/2026). Veja [abaixo](#antigravity-o-que-pode) | Os grátis [só funcionam dentro do OpenCode][15] [busca]; nós abrimos o OpenCode oficial. Termos completos: não confirmado | Chave própria é o caminho que [respostas no fórum do Google][16] indicam para programa de terceiro [busca] | Não confirmado                              |
| Usa os dados para treino    | Pode usar, em conta pessoal; [dá para desligar][17] [busca]                                                          | Pode usar; [dá para desligar][18] [lido]                                                                                            | Os grátis [podem usar][5] [lido]                                                                                          | [Sim, e pessoas podem ler][19] [busca]                                                                     | Alguns modelos [guardam e usam][20] [busca] |
| Protocolo que o app já fala | Sim, o do Codex                                                                                                      | Sim, [ACP][21]; testado só com um servidor de mentira                                                                               | Sim, ACP                                                                                                                  | Sim, pelo OpenCode                                                                                         | Sim, pelo OpenCode                          |
| Só as nossas ferramentas    | **Provado** (abaixo)                                                                                                 | As ferramentas dele passam pelo escudo do app; falta provar com o programa de verdade                                               | Mesmas travas de hoje                                                                                                     | Feito, falta provar no Windows                                                                             | Feito, falta provar no Windows              |

## Antigravity: o que pode

Este documento dizia que usar o Antigravity por outro programa quebrava os termos. Estava velho. As [perguntas oficiais][26], lidas em 27/12/2026, dizem:

- **Pode** rodar o programa oficial, sem mudança, pelas interfaces dele, inclusive com a tela de outro app por ACP. É o que o app faz.
- **Não pode** usar as credenciais ou os tokens dele fora dele, servir várias pessoas com uma conta, nem usá-lo como atalho para o modelo puro.
- **A punição** seria suspender o acesso ao Antigravity, com recurso. O resto da conta Google não é afetado.

Se há plano grátis, e o que ele dá, **não foi confirmado**: o app não diz que há. As regras que o app segue estão em [REGRAS.md](REGRAS.md).

## O ChatGPT com conta grátis

- A OpenAI diz que o Codex [vale em todos os planos, inclusive o grátis][22] [busca].
- O [código oficial do Codex][23] traz a lista de modelos por plano, e `free` está em vários, como o `gpt-6-luna` [lido].
- O download conferido, a entrada pela página oficial, os limites, os erros e as travas já existem no app. Nenhuma trava mudou.

**Ressalvas**

- A mesma documentação recomenda trocar, no futuro, para o "Sign in with ChatGPT". Nele, os planos que podem ser usados em apps são [Go, Plus, Pro e Business][24] [busca]: **o grátis não aparece**. Nenhuma página diz com todas as letras que a conta grátis vale num app de terceiro.
- Se o app virar comercial, este caminho deixa de valer.
- Um anúncio antigo tratava o acesso grátis como [por tempo limitado][25] [busca]. Pode acabar.

## A prova das travas

Codex oficial 0.180.0 (Linux), aberto com as mesmas travas do app, sem conta, contra um servidor de mentira nesta máquina:

- a conversa abriu isolada, sem salvar e sem ler instruções da pessoa;
- o pedido enviado à IA tinha só três ferramentas: `list_files`, `read_file` e `search_files`, as nossas;
- terminal, edição de arquivo e web não apareceram;
- o resultado foi igual com o modelo padrão e com o `gpt-6-luna`.

No Windows, com conta, ainda não foi testado.

## OpenCode sem conta

**Funciona** [provado], com o OpenCode 2.6.7 no Windows.

O texto "Free usage limit reached" enganava. O serviço grátis [só responde a quem usa o OpenCode][10] [lido] e recusa, com esse mesmo texto, o programa que chega sem as ferramentas normais dele. A trava antiga tirava todas da lista. Agora três de leitura (`read`, `glob` e `grep`) ficam na lista e nunca rodam: o próprio programa bloqueia e, se perguntar, o app recusa. Na 0.5 ela conversa e usa as ferramentas do app, sem as do computador.

O que o provedor diz de cada modelo grátis [lido, em [Zen][10]]. Todos são "por tempo limitado":

| Modelo                   | O que acontece com o que a pessoa escreve             | No app                                           |
| ------------------------ | ----------------------------------------------------- | ------------------------------------------------ |
| DeepSeek V4.1 Flash Free | Não guarda e não treina                               | Já vem escolhido                                 |
| Big Pickle               | Pode usar para melhorar o modelo                      | Opção, com aviso                                 |
| Iceman Free              | Guarda e usa para melhorar o modelo                   | Opção, com aviso                                 |
| Hy4.1 Flash Free         | Não guarda e não treina                               | Não mostramos: não terminou uma resposta em 45 s |
| Muse Ember 1.1 Free      | Não treina; guarda por 30 dias; só em algumas regiões | Não mostramos                                    |
| Flint 1.1 Free           | Pode usar para melhorar; guarda por 30 dias           | Não mostramos                                    |
| Nemotron 3.5 Free        | Serviço de teste da NVIDIA, com registro              | Não mostramos                                    |

Se o DeepSeek sair da lista, o app passa para outro grátis que exista, nunca para um pago.

**Não confirmado:** o tamanho do limite, quando ele renova, e se os termos deixam usar o grátis por dentro de outro app. Nós abrimos o programa oficial, sem imitar nada. O serviço pode mudar essa regra sem avisar.

## O que mudou no app

- O OpenCode vem primeiro e já marcado; o ChatGPT vem depois, como "Pede uma conta".
- A tela do ChatGPT diz que a conta grátis pode servir, sem prometer.
- O limite de um plano que não é de 5 horas nem semanal aparece como "Limite do plano". Antes, o mensal da conta grátis apareceria como "Limite de 5 horas".
- Conta recusada pelo ChatGPT não manda mais procurar um plano pago.

## Se não funcionar

Outro caminho é a chave do Google AI Studio pelo OpenCode. Já está no app, com DeepSeek e OpenRouter junto, e falta a prova no Windows. As regras dela estão em [REGRAS.md](REGRAS.md).

[1]: https://help.openai.com/en/articles/7947663-chatgpt-and-openai-api-supported-countries-and-territories
[2]: https://ai.google.dev/gemini-api/docs/available-regions
[3]: https://discuss.ai.google.dev/t/title-gemini-api-free-tier-unavailable-for-my-google-cloud-project-in-brazil/201374
[4]: https://chatgpt.com/plans/free/
[5]: https://github.com/anomalyco/opencode/blob/v2/packages/web/src/content/docs/zen.mdx
[6]: https://ai.google.dev/gemini-api/docs/billing
[7]: https://openrouter.ai/blog/tutorials/free-llm-apis-compared/
[8]: https://learn.chatgpt.com/docs/pricing
[9]: https://antigravity.google/docs/plans/
[10]: https://opencode.ai/docs/zen
[11]: https://openrouter.ai/docs/faq
[12]: https://ai.google.dev/gemini-api/docs/rate-limits
[13]: https://learn.chatgpt.com/docs/app-server
[15]: https://opencode.ai/docs/console/api/inference/
[16]: https://discuss.ai.google.dev/t/please-allow-personal-use-of-antigravity-subscriptions-in-third-party-coding-tools/202740
[17]: https://help.openai.com/en/articles/5722486-how-your-data-is-used-to-improve-model-performance
[18]: https://github.com/google-antigravity/antigravity-cli/blob/main/README.md
[19]: https://ai.google.dev/gemini-api/terms
[20]: https://openrouter.ai/openrouter/free
[21]: https://github.com/google-antigravity/antigravity-cli/blob/main/CHANGELOG.md
[22]: https://help.openai.com/en/articles/11369540-using-codex-with-your-chatgpt-plan
[23]: https://github.com/openai/codex/blob/1c48bf80c58773e3fd012667fa450b66cd5092c0/codex-rs/models-manager/models.json
[24]: https://developers.openai.com/codex/sign-in-with-chatgpt
[25]: https://openai.com/index/introducing-the-codex-app/
[26]: https://antigravity.google/docs/faq
