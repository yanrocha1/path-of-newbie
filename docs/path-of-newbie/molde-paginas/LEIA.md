# Molde das páginas da IA

Visual de uma página de guia que já foi usada e aprovada. A queixa que mais se repetiu em páginas anteriores foi "ficou diferente do meu guia": por isso, siga este molde de perto.

`familia.css`, `estilo.css` e `fichas.css` são o estilo original. As imagens e as fontes que eles citam não estão aqui: use a arte de classe e as fontes que o app já tem.

## De cima para baixo

1. Topo fino e fixo: marca à esquerda, links das seções à direita, o da seção atual em dourado com um traço e um losango embaixo.
2. Abertura com arte grande da classe à direita, sumindo no fundo escuro. À esquerda: linha pequena em maiúsculas douradas (`.kicker`), título enorme em Cinzel com a segunda palavra na cor da classe (`h1 em`), uma frase com a promessa da página e uma faixa de números (`.score`).
3. Título de seção em Cinzel com losango (`h2`).
4. O cartão principal (`.pilot`): abas em cima (`#atos`), e duas colunas (`.duo.play`).
   - Esquerda (`ol.order`), a lista inteira aberta: número dourado `01`, título forte, complemento em cinza, etiqueta verde de bônus ou vermelha de PULE, a instrução em letra grande, a linha verde do que se ganha, a dica com barra dourada.
   - Direita (`aside`), que fica parada ao rolar: cronômetro opcional, `Não saia sem`, caixa de atenção, ícones com nome e uma ou duas linhas.
5. Outras seções: cartões em duas ou três colunas, sequência numerada, comparação em tabela, linha do tempo, cuidados.
6. Fontes no fim, com link.

Passar o mouse ou focar um nome de item ou gema abre a ficha.

## Um passo da lista

```html
<li class="step bonus">
  <b class="num">01</b>
  <div>
    <h3>Título do passo <span>Nv. 10</span><em class="tag bonus">Bônus permanente</em></h3>
    <p class="instruction">O que fazer, em uma ou duas frases.</p>
    <p class="gain">◆ O que se ganha</p>
    <p class="hint"><strong>Dica</strong> · Uma linha.</p>
  </div>
</li>
```

## O que já deu reclamação em páginas assim

- Diferente dos outros guias; sem os ícones dos itens.
- Passo a passo com botão Feito: embaralhava. O texto fica todo aberto, sem marcar.
- Passo que pede uma coisa e não diz onde ela está.
- Citar gema antes do nível em que ela existe.
- Acento quebrado que os testes não viram.
