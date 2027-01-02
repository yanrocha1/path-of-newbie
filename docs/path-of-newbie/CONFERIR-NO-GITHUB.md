# Conferir no GitHub

As máquinas do GitHub conferem o projeto, montam o instalador e o provam no Windows. Nada roda no seu PC e nada disso é publicado. A coleta de preços é outra rotina, a **Preços**, e está em [precos](../../precos/LEIA-ME.md).

## Apertar o botão

1. No repositório, abra a aba **Actions**.
2. À esquerda, escolha a rotina.
3. Aperte **Run workflow**. Na do instalador, dá para escrever um ramo ou um commit.
4. Abra a rodada que apareceu. O **resumo** fica no fim da página dela.

## O que cada rotina faz

| Rotina                            | Quando roda                                                           | O que faz                                                                                |
| --------------------------------- | --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| **Conferir**                      | Em cada pull request para a `main`, em cada push na `main` e no botão | Tipos, lint, formatação, testes da coleta e todos os testes poe2, no Ubuntu e no Windows |
| **Instalador e prova no Windows** | Só no botão                                                           | Monta o instalador, escreve o SHA-256 e o prova em cinco máquinas limpas                 |

As cinco partes da prova:

- **instalar:** página de termos, instalação com `/S`, versão, licenças e `conferir-pacote.mjs`.
- **roteiro:** o app aberto com um perfil novo: fotos, joia, Ctrl+C, rodinha, pastas fechadas, Desfazer, Memória da IA, besourinho e chave falsa. Os sites e a IA são de mentira.
- **gratis:** uma pergunta de verdade ao OpenCode grátis.
- **atualizar:** da 0.8.0 para a versão nova, com os dados de uma pessoa inventada.
- **contas:** entra em contas de mentira, confere que nenhum login do PC foi lido e desinstala.

Cada passo sai como **passou**, **falhou** ou **não deu**. "Não deu" quer dizer que a máquina não conseguiu provar, por exemplo porque o serviço grátis não respondeu. Só "falhou" deixa a rodada vermelha.

## Fotos e instalador

No fim da página da rodada, em **Artifacts**. As fotos estão em `fotos-roteiro`, `fotos-instalar`, `fotos-gratis` e `fotos-atualizar`, por 7 dias. O instalador fica 3 dias, e a pasta montada, 1. Num repositório público, qualquer pessoa com conta no GitHub pode baixar tudo isso.

## O que ainda precisa de pessoa

Do [roteiro da 0.9.0](provas/090-roteiro-windows.md):

- **A1 e A5:** o site do trade de verdade e o que a IA entende dos pedidos.
- **A4:** o passo 2, do nome da conta no filtro, e o passo 5, do `mktemp`.
- **A6:** a linha que a IA anota sozinha, desligar o Anotar automaticamente e o Aprender.
- **A7:** voz, colar, arrastar e escolher foto, e Salvar arquivo.
- **A8:** touchpad, segunda janela e a dica presa.
- **Parte B:** o jogo aberto. As rotinas só provam a joia direta e o Ctrl+C com um item de exemplo.
- **Parte C:** contas, chave e dados de verdade, e a atualização feita por dentro do app.
