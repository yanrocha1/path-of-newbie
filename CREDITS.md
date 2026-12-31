# Créditos, licenças e avisos

O Path of Newbie é um projeto de fãs, independente e gratuito, para ajudar a jogar Path of Exile 2.

A parte feita para o Path of Newbie é de yanrocha1 e gabrielaguiar96, com a licença MIT ([LICENSE](./LICENSE)). Isso inclui as pinturas das classes e os símbolos feitos para o app. As partes abaixo seguem as licenças delas. A arte, os nomes e os textos do jogo são da Grinding Gear Games, e nenhuma licença daqui vale para eles ([NOTICE](./NOTICE)).

## Projetos de código aberto utilizados

### Orca

- **Autor:** Lovecast Inc.
- **Repositório:** https://github.com/stablyai/orca
- **Licença:** MIT License (`Copyright (c) 2026 Lovecast Inc.`, mantida na íntegra em [LICENSE](./LICENSE)).
- Este aplicativo é construído como um fork fino do Orca, com nome, identificador, pasta de dados e atualizações independentes, sem telemetria ou envio de falhas para a Lovecast Inc.

### Path of Building Community (Path of Exile 2)

- **Autor:** Path of Building Community (`PathOfBuildingCommunity/PathOfBuilding-PoE2`)
- **Repositório:** https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2
- **Licença:** MIT License (incluindo LuaJIT, `lua-utf8`, `dkjson`, `xml.lua`, `sha1` e `sha2`, mantida na íntegra em `resources/pob-engine/pob/LICENSE.md`).
- Utilizado para o motor de cálculo de builds em `resources/pob-engine/pob/` (recorte sem artes, sem executáveis gráficos e sem bibliotecas de rede) e para o formato de importação/exportação de personagens de Path of Exile 2.
- **`base64.lua`:** a cópia LGPL v2 do PoB foi substituída por implementação própria MIT em `resources/pob-engine/pob/runtime/lua/base64.lua`.
- **Dados incluídos:** `src/shared/poe2/build/game-names.json` traz só os nomes de bases, itens únicos e gemas da versão 0.28.0 (`config/scripts/poe2/generate-game-names.mjs`), e `resources/poe2-trees/0_1.json` a `0_3.json` trazem dados legados da árvore sem artes. Os nomes e dados do jogo pertencem à Grinding Gear Games.
- **Dicas do jogo:** `src/renderer/src/poe2/game-tip/data/bases.json` e `gems.json` trazem números e textos de bases e gemas da mesma versão 0.28.0 (`config/scripts/poe2/generate-game-tips.mjs`, que também refaz em JavaScript a regra de leitura do `StatDescriber`). Os textos pertencem à Grinding Gear Games.
- **Textos do jogo em português:** `src/renderer/src/poe2/game-tip/data/pt.json` sai de `config/scripts/poe2/generate-game-language.mjs`, que lê os textos do próprio jogo publicados em `repoe-fork.github.io/poe2` (projeto RePoE, https://github.com/repoe-fork/repoe). É o português do Brasil da versão 1.0.1.1.2 do jogo, baixado em 24/12/2026. Quatro frases que o jogo monta na hora foram escritas como na lista pública do site oficial (`br.pathofexile.com/api/trade2/data/stats`). Os textos pertencem à Grinding Gear Games.
- **Item copiado do jogo em português:** `src/main/poe2/item-language/data/portuguese.json` sai de `config/scripts/poe2/generate-item-language.mjs`, com os mesmos textos do RePoE e com as listas públicas do site oficial (`www` e `br.pathofexile.com/api/trade2/data/stats`, lidas uma vez e guardadas em `config/scripts/poe2/game-text/site-stats-pt.json`; só entra o que falta aos textos do RePoE), juntando cada texto em português ao em inglês pelo identificador. O app não consulta esses sites. Os textos pertencem à Grinding Gear Games.
- **Aviso da licença:**

> Copyright (c) 2016 David Gowor
>
> Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

### Koffi

- **Autor:** Niels Martignène
- **Repositório:** https://github.com/Koromix/koffi
- **Licença:** MIT License (`Copyright (C) 2026 Niels Martignène`).
- Utilizado na versão `3.4.1` para carregar `lua51.dll` em processo isolado (`utilityProcess`), sem exigir Python instalado.

### Dados oficiais da árvore de passivas (Grinding Gear Games)

- **Repositório:** https://github.com/grindinggear/poe2-skilltree-export (versão 1.0.1, no commit `1a72b08b7582`, e tags `0.5.5` e `0.4.0`).
- **Dados incluídos:** `resources/poe2-trees/1_0.json`, `0_5.json` e `0_4.json` (apenas coordenadas, ligações, nomes e textos, sem artes, gerados por `config/scripts/poe2/generate-tree-data.mjs`).
- Sem licença open-source no repositório oficial; todos os direitos sobre os dados pertencem à Grinding Gear Games.

### Artes da árvore e dados do Atlas

- **Artes da árvore:** `src/renderer/src/poe2/assets/game-art`, convertidas das folhas da versão 0.28.0 do Path of Building (`config/scripts/poe2/generate-game-art.py`).
- **Árvores do Atlas:** `resources/poe2-atlas` e os emblemas das mecânicas, do RePoE (https://github.com/repoe-fork/poe2, sem licença declarada, `config/scripts/poe2/generate-atlas.mjs`).
- **Opções dos mestres do Atlas:** `src/shared/poe2/atlas-masters/masters.json`. Os efeitos vêm do RePoE, versão 1.0.1.2.3 do jogo, pelo mesmo gerador; o nome, a linha e o número de cada uma, de guias públicos da versão 1.0. Os textos são da Grinding Gear Games.
- **Opções dos pontos do Atlas, o que cada ponto pede e os códigos do registro:** `config/scripts/poe2/atlas-options`, juntados às árvores do Atlas. Os textos são da Grinding Gear Games, lidos uma vez do PoE2DB (https://poe2db.tw) em 27/12/2026. O app não consulta esse site.
- **Ícones dos pontos do Atlas:** `atlas-128.webp` e `atlas-88.webp`, copiados do exile.sh (https://github.com/natedunn/exile.sh, código sob licença MIT) e, um deles, do PoE2DB (https://poe2db.tw).
- As artes, os nomes e os textos pertencem à Grinding Gear Games. Origem exata de cada arquivo em [NOTICE](./NOTICE).

### NeverSink (filtro de itens)

- **Autor:** NeverSink (`NeverSinkDev/NeverSink-Filter-for-PoE2`)
- **Repositório:** https://github.com/NeverSinkDev/NeverSink-Filter-for-PoE2
- **Licença:** MIT License.
- Nenhum filtro dele vem dentro do app nem deste repositório. Quando a pessoa aceita uma versão nova, o app baixa os sete níveis da página oficial e escreve o `Path of Newbie.filter` por cima. O nome, o link e o aviso de licença vão no começo do arquivo.

### Exiled Exchange 2

- **Autores:** Alexander Drozdov (Awakened PoE Trade) e Kvan7
- **Repositório:** https://github.com/Kvan7/Exiled-Exchange-2
- **Licença:** MIT License.
- Utilizado para saber como o jogo em português escreve o que fica em volta dos mods de um item copiado (`src/shared/poe2/copied-item/portuguese-words.ts`): só as palavras do jogo, sem código.
- **Endereços das imagens:** `src/main/poe2/game-pictures/data/pictures.json` diz onde o site oficial do jogo tem a imagem de cada gema, base e único (`config/scripts/poe2/generate-game-pictures.mjs`, da lista `items.ndjson` do projeto; os do que empilha vêm da lista pública do site de trocas, em `site-static-list.json`). O que essa lista não tem foi achado à mão (`docs/path-of-newbie/dados/fotos-achadas.json`) e parte vem da PoE2 Wiki (https://www.poe2wiki.net), só quando o site oficial não tem. A arte é da Grinding Gear Games. Esse arquivo só tem endereços. As poucas imagens que vêm no app estão na parte 5 do [NOTICE](./NOTICE).
- **Aviso da licença:**

> MIT License
>
> Copyright (c) 2020 Alexander Drozdov
>
> Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## Aviso de não afiliação

Este aplicativo **não é afiliado, endossado, patrocinado ou aprovado pela Grinding Gear Games (GGG)**.

_Path of Exile_ e _Path of Exile 2_ são marcas registradas da Grinding Gear Games. Todos os direitos sobre o jogo, suas marcas, itens e artes pertencem à Grinding Gear Games.
