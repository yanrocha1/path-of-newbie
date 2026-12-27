# Onde o arquivo fica

Hoje, num **gist** do GitHub: não custa nada, tem endereço fixo e a troca do arquivo é de uma vez. O histórico do repositório não cresce.

Se um dia muita gente usar o app, o **GitHub Pages** é a troca natural:

|                  | GitHub Pages                                  | Arquivo de release                          |
| ---------------- | --------------------------------------------- | ------------------------------------------- |
| Custo            | Zero em repositório público                   | Zero                                        |
| Limite           | 100 GB por mês, sem corte seco                | Sem limite de tráfego                       |
| Histórico do git | Não cresce: o arquivo vai direto para o Pages | Não cresce: o arquivo é trocado             |
| Troca do arquivo | De uma vez: quem lê pega o velho ou o novo    | Apaga e envia: por instantes não há arquivo |
| Endereço         | Curto e fixo                                  | Fixo, mas passa por um redirecionamento     |

O limite do Pages sobra. Um arquivo de 500 itens fica com uns 45 KB, e bem menos compactado. Cem pessoas com o app aberto o mês inteiro, lendo uma vez por hora, somam 3,2 GB, mesmo sem compactar. O Pages não aceita ser hospedagem de negócio nem de serviço pago.

## A agenda do GitHub

- **Repositório parado:** num repositório público, a agenda é desligada depois de **60 dias sem atividade**. Gravar no gist não conta como atividade. Religar é um clique, e o app mostra os preços como velhos até lá.
- **Atraso:** a agenda atrasa e às vezes pula uma vez, mais na virada da hora. Por isso roda no minuto 23.

Fontes, lidas em 24/12/2026: [limites do Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits), [releases](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases), [agenda](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule).
