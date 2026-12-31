# Contrato do arquivo com o app

**Endereço:** `https://raw.githubusercontent.com/yanrocha1/path-of-newbie/precos-no-ar/unicos.json`, com um arquivo novo a cada 30 minutos. O GitHub repete a mesma resposta por até 5 minutos. No app, ele fica num lugar só do código. Mudança que quebre o app ganha outro endereço.

```json
{
  "formato": 1,
  "liga": "Liga Inventada",
  "coletadoEm": "2030-01-01T12:00:00.000Z",
  "valeAte": "2030-01-01T14:30:00.000Z",
  "fonte": { "nome": "…", "pagina": "https://…", "credito": "…" },
  "itens": [
    { "nome": "Único 1", "base": "Base Inventada", "valor": 12.5, "moeda": "divine" },
    { "nome": "Único 2", "base": "Base Inventada", "valor": 3, "moeda": "divine", "incerto": true }
  ],
  "cambio": { "chaos": 12.5, "exalted": 1, "divine": 250 },
  "semPreco": [
    {
      "nome": "Único 7",
      "base": "Base Inventada",
      "ultimoConfiavel": { "valor": 17, "moeda": "exalted" },
      "leituras": 2,
      "salto": { "moeda": "exalted", "dobras": 3 }
    }
  ],
  "estado": {
    "situacao": "certo",
    "motivo": "",
    "desde": "2030-01-01T12:00:00.000Z",
    "proximaTentativa": "2030-01-01T12:20:00.000Z"
  },
  "referencia": { "coletadoEm": "2030-01-01T04:00:00.000Z", "itens": [], "semPreco": [] }
}
```

- **Achar o item:** por `nome` e `base` juntos, como a fonte escreve. `moeda` é `chaos`, `exalted` ou `divine`.
- **A base faz parte da chave.** O mesmo único em outra base (`Runeforged …`, `Runemastered …`) é outro item, com outro preço.
- **`incerto`** só aparece quando é `true`: há de 3 a 9 anúncios. Mostre o valor com um aviso. Com menos de 3, o item fica sem preço.
- **`cambio`** diz quanto vale uma de cada moeda, em exalted. Serve para mostrar em outra moeda e para comparar preços. Pode faltar: aí mostre na moeda do item.
- **`empilhaveis`** (a partir do app 0.4.2) traz o preço de **uma unidade** de moedas, runas, essências, gemas brutas e outros itens de pilha: `{ "coletadoEm": "…", "moeda": "divine", "precos": { "Orbe Inventado": 0.004 } }`, com o nome em inglês. Pode faltar, e tem a hora dele: a regra das 48 horas olha essa hora. `parado` é memória do programa. A versão 0.4.1 pula esta parte, então nada do resto pode mudar por causa dela.
- **Tamanho:** a versão 0.4.1 recusa um arquivo de mais de 512 KB. Perto disso, a coleta deixa os empilháveis de fora.
- **`semPreco` é memória do programa.** O app não mostra esses números: trata o item como sem preço.
- **`referencia` também é memória do programa:** os preços de até 12 horas atrás, com que cada coleta é comparada. O app não lê. Em `estado`, `seguidas` e `avisadoEm` contam as falhas para o e-mail.
- **É uma estimativa** do item em geral. Não considera os números sorteados nem se está corrompido.

**Leitura:** uma vez por hora com o app aberto. Ao copiar um item, se a última leitura foi há 15 minutos ou mais, o app lê de novo antes de dizer o preço: espera até 2 segundos, senão responde com o que tem e troca quando chegar. Uma leitura por vez, e uma que falha também conta. Guarde a última cópia boa. Arquivo que não se lê ou com `formato` diferente de 1 vale como fora do ar.

| Agora                                                 | O que mostrar                           |
| ----------------------------------------------------- | --------------------------------------- |
| Até `valeAte`                                         | O valor, com a moeda e o crédito        |
| Depois de `valeAte`, com `coletadoEm` de até 48 horas | O valor, com "preço de" e a data e hora |
| `coletadoEm` com mais de 48 horas                     | "Sem preço recente", sem número         |

- **`valeAte`** já conta o tempo que a fonte pede para guardar, mais a folga da agenda: de 2,5 a 26 horas depois de `coletadoEm`. O app não precisa calcular nada.
- **Data no futuro:** se `coletadoEm` estiver mais de 10 minutos à frente do relógio do computador, um dos dois está errado. Mostre o valor com "preço de" e a data, como se tivesse vencido.
- **`estado` diz como vai a coleta**, e não muda a tabela. `situacao` é `certo`, `falhou` (tenta de novo na próxima vez da agenda), `esperando` (a fonte pediu uma pausa) ou `parado` (só volta com uma pessoa). `desde` é quando a situação deixou de ser `certo`. Em `parado`, o app pode dizer "Atualização de preços parada". `motivo` e `proximaTentativa` são para quem cuida da coleta: não mostre, nem use para decidir quando ler.
- **Fora do ar:** use a cópia guardada, com a mesma tabela. Sem cópia: "Preço indisponível agora". O resto do app segue normal.
- **Item fora de `itens`:** "Sem preço confiável". Nunca zero.
- **Liga:** só mostre valor se a liga do personagem for igual a `liga`, letra por letra, sem contar maiúsculas nem espaços nas pontas. Hardcore, solo e permanente são outras ligas, com outro nome: "HC" na frente já é diferente.
- **Não sabe a liga do personagem:** o app compara com a liga atual, a mesma dos links de troca dele, e escreve o nome da liga junto do preço, para quem joga em outra perceber. Se o arquivo for de outra liga, não mostre nada de preço.
- **Crédito:** `fonte.credito` com o link `fonte.pagina`, perto do valor.

**Privacidade:** o app só baixa o arquivo inteiro, igual para todos. Não manda nome, conta, personagem, build, item procurado, código de identificação nem nada no endereço. Como em qualquer site, o GitHub vê o endereço de internet de quem baixa. O app nunca chama a fonte direto.
