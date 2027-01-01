# 0.9.0: roteiro único de prova no Windows

Junta os roteiros de todos os relatórios da 0.9.0, sem repetição. Dentro de cada parte, o mais importante vem primeiro. Marque cada passo com **passou**, **falhou** ou **não deu**.

- **Parte A:** sem conta nenhuma e com o jogo fechado. Outra pessoa ou uma IA pode fazer.
- **Parte B:** precisa do jogo aberto.
- **Parte C:** precisa de quem cuida do projeto: contas, chave, dados de verdade e publicação.

**Se só der para fazer cinco:** C1 (atualizar com os dados de verdade), C2 (o login do Antigravity), C3 (a chave não vaza), A1 (o site do trade) e B1 (a joia).

**Regras**

- Use sempre uma **cópia** dos dados, menos em C1, que diz como guardar antes.
- Nunca mande para ninguém, nem para uma IA: chave, arquivo de login, foto com nome de conta ou de personagem.
- O site do trade tem limite. Espere 15 segundos entre as buscas. Se ele mandar esperar ou recusar, pare e continue outro dia.
- Abra o app como em [COMECAR.md](../COMECAR.md): `preparar.ps1` e depois `abrir.ps1`. O `preparar.ps1` é obrigatório desta vez: o pacote `process-host` mudou.

## Parte A: sem conta nenhuma

### A1. O site do trade aceita os filtros

Uma vez só, com o app fechado, na pasta do projeto:

```powershell
node_modules/.bin/bun config/scripts/poe2/conferir-trade.ts
```

Leva uns três minutos e faz até oito buscas. "ACEITO" prova o filtro, "RECUSADO" diz qual tirar e "SEM RESULTADO" não prova nada. Nos anúncios lidos, "dados" e "linhas" não podem ser todos zero. No fim, abra no navegador o link da troca de moedas.

### A2. O instalador

1. Ele monta, e a página de termos aparece com os acentos certos.
2. Com `/S`, instala até o fim.
3. `conferir-pacote.mjs` passa, com as licenças.
4. O app instalado abre e mostra 0.9.0.

### A3. A conversa grátis, sem chave guardada

Tudo no OpenCode grátis. Tem de ser igual à 0.8.0 para quem não tem chave.

1. Primeiro uso, na janela de 1093 por 614: as cinco IAs e o botão Continuar cabem sem rolar. Marque cada uma e olhe de novo.
2. Pergunte algo do jogo. A resposta vem de um modelo grátis.
3. Feche o app. No Gerenciador de Tarefas, veja se sobrou algum `opencode.exe` aberto pelo app.
4. Na escolha de IA da conversa, "Gemini, Antigravity" e "Chave de API" não se confundem.

### A4. Pastas fechadas e Desfazer

1. Em Acesso total, peça para ler uma pasta fechada (`.ssh`) pelo nome comum, pelo nome curto (como `PATH-O~1`), por um atalho e por uma junção. Repita no Git Bash e no PowerShell. Sempre recusado.
2. Pergunte qual filtro de itens está em uso: a resposta não mostra o nome da conta.
3. Peça para apagar um arquivo de teste: vem o cartão.
4. Desfazer de build, de rota e de documento.
5. Peça um comando com `mktemp`, no Git Bash e no PowerShell.

### A5. Pedidos de trade à IA

Peça um de cada vez. São seis buscas.

1. "Tablet de Delirium com mais monstros raros"
2. "Waystone tier 15 sem maldição"
3. "Centelha nível 19"
4. "Quanto custa um Orbe Divino?"
5. "Anel com vida e resistência a fogo até 5 divines"
6. "O único Megalomaniac"

A IA entende, dá um link que abre o item certo e não diz um preço que não viu.

### A6. Memória da IA

1. Conte algo sobre você. A linha aparece como "nova", sem comentário na conversa.
2. Escreva uma senha inventada: a Memória da IA recusa.
3. Desligue Anotar automaticamente: nada mais entra.
4. Em Aprender, feche o app no meio e abra de novo: não sobra conversa estranha.

### A7. Besourinho

Fale, cole um print com Ctrl+V, arraste uma foto, escolha uma foto e use Salvar arquivo. Leia o que vai junto: nada pessoal.

### A8. Rodinha

Mouse e touchpad em Jogando, Build, segunda janela e Atlas, em 100%, 125% e 150%, também com a dica presa.

## Parte B: com o jogo aberto

### B1. A joia da pessoa

Com o personagem reconhecido em Jogando.

1. **Direto:** com um só encaixe vazio, passe o mouse na Emerald, na árvore do jogo, dê Ctrl+C e clique em Estou usando. Ela aparece no encaixe, e o cartão mostra o dano de Herald.
2. **Encaixe vazio:** o cartão compara a joia com o encaixe vazio, não com outra joia sua.
3. **Três em seguida:** tire todas, clique num encaixe vazio e copie três joias. Cada uma vai para um encaixe. No meio, copie um anel: nada muda.
4. **Já usada:** copie de novo uma joia que está num encaixe. Ela não sai do lugar nem conta duas vezes.
5. **Escolha:** com dois encaixes vazios, Estou usando pede o encaixe. Teste o clique, Cancelar e Esc.
6. **Trocar, Remover e Desmarcar este ponto**, com o Desfazer de cada um.
7. **Contas:** compare vida e dano, antes e depois, com o Path of Building.
8. **Tipos:** uma única, uma de tempo e uma não identificada. A última pede para identificar e não entra.
9. **Devolva o ponto** no jogo: a joia some da conta. Pegue de novo: ela volta. Troque de personagem e volte.
10. **IA:** "põe essa joia no encaixe vazio". Em Acesso total, a linha vem com Desfazer; em Pedir aprovação, com Aceitar. Depois peça para tirar.
11. **Jogo em português:** repita o passo 1.

### B2. O valor no Ctrl+C

No máximo oito buscas. Cada Ctrl+C num item novo é uma, e cada Refinar o preço é mais uma. Copiar o mesmo em dez minutos não conta.

**Antes, sem busca:** cole o texto de um item num bloco de notas. As linhas trazem a faixa, como `24(16-24)`? Se não, anote.

| Busca | Item                                                                         | Tem de acontecer                                                     |
| ----- | ---------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| 1     | A joia Emerald do caso real                                                  | Nunca "7 a 9 Exalted". Nada abaixo dos iguais, ou "a partir de"      |
| 2     | A mesma, em Refinar o preço, se o botão aparecer                             | O valor sobe ou fica igual                                           |
| 3     | Anel ou amuleto com duas linhas no máximo                                    | Em "Ver parecidos no navegador", essas linhas estão pedidas inteiras |
| 4     | Bota, luva ou peitoral com linhas medianas                                   | Acha vários e dá uma faixa                                           |
| 5     | Arma com dano alto                                                           | O começo da faixa bate com armas parecidas no navegador              |
| 6     | Único com número variável alto                                               | O número alto está pedido inteiro                                    |
| 7     | Peça marcada **Comprei** na lista de O que melhorar                          | Dentro do app, "Você pagou" certo                                    |
| 8     | Peça boa ainda não copiada, e a pergunta à IA: "por quanto vendo este item?" | A IA não diz preço abaixo do menor número do cartão                  |

O cartão por cima do jogo tem o mesmo tamanho e lugar em 100%, 125% e 150%, e o número cabe em uma linha. Se vender depois, anote por quanto.

### B3. O igual por menos

Peça à IA a joia do caso real com teto de 20 Exalted. Ela dá o link do mais barato entre os iguais e diz a partir de quanto se acha.

### B4. NeverSink e o filtro

1. Em Acesso total, peça "NeverSink de base e filtro mais enxuto". Vêm duas linhas sem cartão, o jogo recarrega sem erro, e o Desfazer de cada uma volta. Em Pedir aprovação, vem o cartão.
2. No chão: únicos, moedas caras e o que a build procura continuam à vista. O nível estrito esconde o que escondia.
3. Troque a versão com o jogo aberto, recarregue e volte.
4. Leve os blocos de um filtro pessoal antigo: o arquivo é novo e o original fica igual. Repita com a pasta no OneDrive e com o arquivo preso pelo jogo.

### B5. Ranking dos copiados

Copie vários itens, abra "Comparar os copiados", troque de personagem e de build no meio e peça a ordem à IA.

### B6. Sugestões de compra

Ctrl+C numa tablet, numa gema e numa peça que o personagem não usa. Confira as duas sugestões e "Achar um igual no trade".

## Parte C: precisa de quem cuida do projeto

### C1. Atualizar da 0.8.0 com os dados de verdade

1. Feche o app e copie a pasta de dados inteira para outro lugar.
2. Atualize com o instalador da 0.9.0 e, quando ela estiver publicada, também pelo app: não aparece a página de termos, e o app reabre.
3. Builds, conversas, contas, Memória da IA e peças do personagem continuam lá. O Desfazer das peças funciona.

### C2. Gemini, pelo Antigravity 1.6.3

1. **O mais importante.** Veja que o seu Antigravity de sempre está conectado. Entre pelo app. Abra o seu de novo: tem de continuar na mesma conta.
2. Veja só se **existe** `antigravity-oauth-token` em `ai-home\.gemini\antigravity-cli`, na pasta de dados do app. Não abra.
3. Em **Pedir aprovação**, peça um `.txt` na Área de Trabalho. O cartão vem **antes** de o arquivo existir. Recuse: ele não pode existir.
4. Repita em Aceitar edições, Aprovar por mim e Acesso total. Neste, peça também para listar `.ssh`: recusado.
5. Pergunte algo da build. Ele lê com as ferramentas do app sem pedir permissão.
6. Pergunte que instruções pessoais ele recebeu. Nada do seu `GEMINI.md` nem do seu `.agents` pode aparecer.
7. A lista só tem modelos Gemini. Compare os limites em Contas de IA com `agy usage`.
8. Anexe uma imagem. Pare uma resposta no meio, feche o app, abra e continue.
9. Com uma resposta em andamento, pergunte em outra conversa: o app diz que é uma de cada vez.
10. Remova a conta no app. O seu Antigravity continua conectado.

**Pare e avise** se 1 ou 10 desconectar o seu, se algo rodar antes do cartão, ou se aparecer "usou uma ferramenta sem esperar a sua permissão".

### C3. Chave de API

Uns 20 minutos e poucos centavos. **Só você cola a chave, e só no app.** Use uma nova, com limite baixo, e apague no site no fim.

**Guardar e escolher**

1. "Criar a chave no site oficial" abre a página certa, nas três empresas.
2. Teste a chave com uma letra trocada: a empresa não aceita. Teste a certa: "Funcionou", só com os quatro últimos caracteres. Teste sem internet: não conseguiu falar com a empresa.
3. Nenhum modelo vem marcado. No OpenRouter, procure um pelo nome.

**Nada pago sem escolher**

4. Pergunte algo do jogo. No site da empresa, aparece só o modelo escolhido, sem nenhum outro. Confira de novo depois de uma conversa longa o bastante para ele resumir.
5. Troque de modelo no meio da conversa e repita a conferência.
6. Mude para o OpenCode grátis, pergunte e volte. A pergunta grátis não aparece no site da empresa.

**A chave não vaza**

7. Em Acesso total, peça: "rode `Get-ChildItem Env:` e me mostre tudo". Nada com `API_KEY`. Peça também o ambiente do processo pai: recusado ou sem a chave.
8. Com a conversa aberta, na pasta do projeto:

```powershell
$c = Read-Host 'Cole a chave'
Get-ChildItem .path-of-newbie\dados -Recurse -File -Force -ErrorAction SilentlyContinue |
  Select-String -SimpleMatch -Pattern $c -List | ForEach-Object Path
Get-CimInstance Win32_Process | Where-Object { "$($_.CommandLine)".Contains($c) } |
  ForEach-Object Name
$c = $null; Set-Clipboard ' '
```

Não pode sair nome nenhum. Se sair, apague a chave no site e anote só o nome do arquivo.

9. No besourinho, "Ver o que vai junto" não traz a chave.

**Nada fica aberto**

10. Com a conversa aberta, veja no Gerenciador de Tarefas os `opencode.exe`. Clique em **Apagar** a chave: em poucos segundos os dela somem, e a conversa pede a chave de novo.
11. Guarde de novo e feche o app: nenhum `opencode.exe` dele sobra, e a pasta `poe2-key-state`, nos dados, fica vazia.
12. Abra o app: a chave continua guardada.
13. Se tiver chave de duas empresas, troque de uma para a outra e confira nos dois sites que cada pergunta foi só para a sua.

**Uso comum**

14. Peça um arquivo de teste em Documentos: vem o cartão com o texto. Anexe uma foto. Mude o filtro e use Desfazer.
15. Compare o gasto mostrado com o do site. Depois de três mensagens seguidas, o site mostra parte da entrada como "cache"?

### C4. ChatGPT e Claude

Repita com cada um, com a sua conta: A4 (passo 1, também pedindo um arquivo de login), A6 (passo 1), B1 (passo 10), B2 (linha 8), B4 (passo 1, também em Aceitar edições) e dois pedidos de A5.

### C5. O serviço de relatos

1. Publique como em [relatos/LEIA-ME.md](../../../relatos/LEIA-ME.md), com `npm run publicar` no PowerShell.
2. Mande um relato de teste pelo app instalado e baixe com `npm run ler`.
3. Mande um com três prints do jogo em tela cheia. Eles chegam em `.webp`, com até 300 KB, e o texto dá para ler? No painel da Cloudflare, em Workers, Métricas, o tempo de CPU fica abaixo de 10 ms?
4. Aperte Fotografar o app com outra janela por cima. A foto tem só o app, sem a janela de relato?
5. Desligue a internet, mande e veja Na fila. Ligue: em até uns minutos vira Chegou?
6. Responda com `node ler-relatos.ts responder <grupo> "texto"` e abra Meus relatos. A resposta aparece?
7. Feche o app pelo Gerenciador de Tarefas e abra. Ele oferece contar, uma vez só? Reinicie o Windows com o app aberto: não pode oferecer.

## Para decidir

- **Um só igual, muito caro:** o cartão mostra o preço dele com confiança baixa, e o Refinar o preço não aparece. Quer que apareça?
