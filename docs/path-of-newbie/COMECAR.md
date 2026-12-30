# Como começar

## Preparar o PC

Precisa de Windows 10 ou 11 de 64 bits, uns 5 GB livres no disco, 16 GB de RAM ou mais, Git e **Node 24**. Clone numa pasta curta e sem espaços no nome, como `D:\path-of-newbie`.

O app também usa algumas **partes nativas** do Orca, já compiladas. O roteiro consegue de dois jeitos e escolhe sozinho:

- **Copiar** de um Orca **1.4.309** instalado. Ele só lê o Orca, não muda nada nele.
- **Compilar**, se você tiver as Build Tools de C++ da Microsoft e o Python 3.

Se não houver nenhum dos dois, ele diz o que falta e para. Ele nunca instala nada no Windows.

O endereço está no botão **Code** da página do projeto no GitHub.

```powershell
git clone <endereço deste repositório> path-of-newbie
cd path-of-newbie
powershell -NoProfile -ExecutionPolicy Bypass -File config\scripts\poe2\windows\preparar.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File config\scripts\poe2\windows\abrir.ps1
```

| Etapa                     | Tempo medido       | Espaço      |
| ------------------------- | ------------------ | ----------- |
| Clonar                    | menos de um minuto | até 0,6 GB  |
| `preparar.ps1`            | 2 minutos          | mais 2,3 GB |
| `abrir.ps1`, primeira vez | quase 3 minutos    | pouco       |
| `abrir.ps1`, depois       | 30 segundos        | pouco       |

O tempo do download depende da sua internet.

**O que foi provado:** em 23/12/2026, numa cópia nova do repositório, num PC só, com o caminho de **copiar**. O caminho de **compilar** está escrito, mas não foi provado, porque aquele PC não tem as Build Tools. Se algo falhar, abra uma _issue_ com o texto do erro, sem nome de conta nem de pasta pessoal.

**Quando atualizar o código** (`git pull`), rode o `preparar.ps1` de novo. Se nada mudou, leva segundos.

**Não use `pnpm install`, `pnpm dev` nem `pnpm test`.** Eles podem refazer a instalação do jeito do Orca, fora desta pasta, e pedir as Build Tools. Aconteceu no teste. Se acontecer com você, apague `node_modules` e rode o `preparar.ps1`.

**Suas IAs ficam separadas.** O `abrir.ps1` usa uma pasta de usuário só do app, dentro do projeto. Ele não usa os seus logins nem os seus plugins de Claude ou ChatGPT, e por isso pede para entrar na conta de novo. Nunca abra o app de outro jeito: já houve um caso em que uma IA aberta pelo app de teste apagou plugins do ChatGPT.

**O app abre na aba Jogando.** Sem build, ela mostra como trazer a sua ou olhar um exemplo.

Tudo o que é gravado fica em `.path-of-newbie`, que o Git ignora. Apagar `.path-of-newbie\dados` faz o app começar do zero.

## Cuidado com a memória

- A checagem de tipos padrão do Orca chegou a 23 GB e travou um PC. Use sempre com `--compiler=bun`:

```powershell
node config/scripts/typecheck/project-execution/run-typecheck-projects-in-parallel.mjs --compiler=bun --bun-concurrency=2 --bun-threads=2 --project=config/tsconfig.tc.web.json
```

- Testes, só no que você mudou:

```powershell
node node_modules/vitest/vitest.mjs run --config config/vitest.config.ts --maxWorkers=2 <arquivo.test.ts>
```

- Uma coisa pesada por vez, e nada pesado com o jogo aberto.

## Medir a memória e a velocidade

Feche o jogo e o app, rode e não mexa no PC até acabar. O roteiro se recusa a rodar se um dos dois estiver aberto.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File config\scripts\poe2\windows\medir.ps1 -AntesEDepois
```

Ele prepara esta cópia, mede o app instalado, mede esta cópia e mostra a diferença. Usa uma pessoa inventada: os seus Documentos, as suas contas e o registro do jogo não são lidos nem mudados. A janela fica fora da tela.

**O projeto tem de estar fora do disco do Windows**, como em `D:\path-of-newbie`. Se a pasta do projeto ou a temporária estiver lá, ele para antes de gravar. Ele diz antes o que baixa, de onde, onde guarda e quanto ocupa, e confere o espaço livre: 5 GB para preparar, 1 GB só para montar. Se `node_modules` ou outra pasta dele for atalho para fora do projeto, ele também para, e o `preparar.ps1` faz o mesmo. No fim diz o que ficou e mostra as linhas para apagar.

Sem `-AntesEDepois`, mede só esta cópia, em cerca de um minuto. Para ver dez minutos com o app minimizado, junte `-Fundo 10`.

Os 30 itens de mentira aparecem no histórico da área de transferência (Win+V), se ele estiver ligado. O que estava copiado volta no fim.

## Mandar o seu trabalho

1. No GitHub, faça a sua cópia do projeto com o botão **Fork** e clone essa cópia.
2. Crie um ramo com um nome curto: `git switch -c minha-mudanca`.
3. Trabalhe em pedaços pequenos e envie: `git push -u origin minha-mudanca`.
4. Abra um _pull request_ para `main` neste projeto. Diga o que mudou, como você testou e coloque uma imagem se for tela.
5. Quem escreveu não confere: outra pessoa olha antes de juntar. Ninguém envia direto para `main`.

O resto está em [CONTRIBUTING.md](../../CONTRIBUTING.md). Combinados, dúvidas e problemas ficam nas _issues_.

## Onde fica o nosso código

| Pasta                                    | O que tem                                                      |
| ---------------------------------------- | -------------------------------------------------------------- |
| `src/renderer/src/poe2`                  | Telas, conversa, textos em português e inglês                  |
| `src/main/poe2`                          | Motor da build, IA e segurança                                 |
| `src/shared/poe2`                        | O que os dois lados usam, com a lista do que a tela pode pedir |
| `resources/pob-engine`                   | Motor do Path of Building                                      |
| `resources/poe2`, `resources/poe2-trees` | Marca e dados da árvore                                        |

O resto é o Orca. Mexa o mínimo e marque com um comentário `poe2:`. Assim ainda dá para receber as atualizações dele.

## Atualizar os textos do jogo

```
node config/scripts/poe2/generate-game-tips.mjs
node config/scripts/poe2/generate-game-language.mjs --game-version=0.5.0
```

O primeiro lê o Path of Building que vem no app. O segundo precisa de internet para `repoe-fork.github.io`, mostra quanto foi traduzido e de qual português é o texto, e não grava se vier pouco. Ponha a versão atual do jogo no fim. Para não baixar de novo, passe uma pasta com a cópia no lugar da versão. O que não tem tradução certa fica em inglês.
