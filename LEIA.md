# Guias: fotos da página inteira

As imagens de item, gema e pintura são as de verdade, das que já estão no repositório. Nomes de lugar, números e preços são inventados.

A nuvem não alcança o site do jogo nem a PoE2 Wiki, então as duas imagens pedidas à wiki não aparecem aqui (o passo 4 da campanha e "Um bom lugar para treinar" na mecânica): a seção se arruma sem elas. Para tirar as mesmas fotos com internet, no ramo `claude/guias-soltos`:

    node config/scripts/poe2/fotos-dos-guias.mjs

- `guias/`: campanha, mecânica e peça, e uma página simples como uma IA barata escreve, em 1440 e 1920. Também a peça em inglês, a campanha com spoilers e a mecânica sem nenhuma imagem dos sites.
- `guia-antigo/antes` e `guia-antigo/depois`: os mesmos dois guias antigos, sem mudar uma letra do texto.
- `rolando/`: a janela em 1093, na abertura e com o menu no alto.
- `arquivo-baixado/`: o arquivo aberto sozinho num navegador sem internet, em 1440.
