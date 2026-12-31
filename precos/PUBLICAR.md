# Onde o arquivo fica

Num ramo deste repositório, o `precos-no-ar`, só com o `unicos.json` e um LEIA-ME curto. Não custa nada: num repositório público, as máquinas do GitHub são de graça. Não precisa de chave, o endereço é fixo e a troca do arquivo é de uma vez. A cada coleta o ramo é refeito com um commit só, sem pai, então o histórico não cresce.

O `raw.githubusercontent.com` guarda cada resposta por 5 minutos. O programa lê o ramo pela API, para nunca comparar com um arquivo velho nem furar uma espera.

Até a versão 0.14.0 o app lia um gist. Quem ainda não atualizou continua lendo de lá: quando a coleta antiga parar, essas versões mostram "Sem preço recente" depois de 48 horas.

Se um dia muita gente usar o app, o **GitHub Pages** é a troca natural:

|                  | GitHub Pages                                  | Arquivo de release                          |
| ---------------- | --------------------------------------------- | ------------------------------------------- |
| Custo            | Zero em repositório público                   | Zero                                        |
| Limite           | 100 GB por mês, sem corte seco                | Sem limite de tráfego                       |
| Histórico do git | Não cresce: o arquivo vai direto para o Pages | Não cresce: o arquivo é trocado             |
| Troca do arquivo | De uma vez: quem lê pega o velho ou o novo    | Apaga e envia: por instantes não há arquivo |
| Endereço         | Curto e fixo                                  | Fixo, mas passa por um redirecionamento     |

O limite do Pages sobra. Um arquivo de 500 itens fica com uns 90 KB com a referência, e bem menos compactado. Cem pessoas com o app aberto o mês inteiro, lendo uma vez por hora, somam 6,5 GB, mesmo sem compactar; quem copia itens o tempo todo lê até quatro vezes por hora. O Pages não aceita ser hospedagem de negócio nem de serviço pago.

## A agenda do GitHub

- **Repositório parado:** num repositório público, a agenda é desligada depois de **60 dias sem atividade**. Não conte com o commit do robô no ramo dos preços como atividade. Religar é um clique, e o app mostra os preços como velhos até lá.
- **Atraso:** a agenda atrasa e pula, mais na virada da hora. Em 31/12/2026 não disparou nenhuma vez em duas horas e meia. Por isso quem mantém a coleta é a [corrente](LEIA-ME.md#a-corrente), e a agenda, nos minutos 17 e 47, só a religa.

Fontes, lidas em 24/12/2026: [limites do Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits), [releases](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases), [agenda](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule).
