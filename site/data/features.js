// One entry per feature, in the order they appear. How to add one: site/README.md
// The pictures are in images/app/en and images/app/pt, with the same name and size in both.
export const features = [
  {
    id: 'item-copy',
    icon: 'copy',
    layout: 'loot',
    title: { en: 'Item copy', pt: 'Item copiado' },
    headline: { en: 'Ctrl+C on an item. *Is it worth it?*', pt: 'Ctrl+C no item. *Vale a pena?*' },
    text: {
      en: 'Copy an item in the game. On top of the game, the app shows what people ask for similar ones and whether it beats what you wear.',
      pt: 'Copie um item no jogo. Por cima do jogo, o app mostra quanto pedem por parecidos e se ele é melhor do que o que você usa.'
    },
    sizesLabel: { en: 'How much Ctrl+C shows', pt: 'Quanto o Ctrl+C mostra' },
    // The three sizes of the app. Each picture lies over images/app/*/game.webp, in the place the app gives it.
    sizes: [
      {
        id: 'card',
        name: { en: 'Simple', pt: 'Simples' },
        text: {
          en: 'A small card beside the item: the price, and what goes up or down if you wear it.',
          pt: 'Um cartão pequeno ao lado do item: o preço e o que sobe ou desce se você usar.'
        },
        image: {
          src: 'copy-card.webp',
          width: 800,
          height: 756,
          alt: {
            en: 'The simple card, for a ring: 4 to 5 Divine, good confidence, worth using, fire resistance goes from 22% to 60% and life from 612 to 705',
            pt: 'O cartão simples, de um anel: 4 a 5 Divine, confiança boa, vale usar, a resistência a fogo vai de 22% para 60% e a vida de 612 para 705'
          }
        }
      },
      {
        id: 'column',
        name: { en: 'Medium', pt: 'Média' },
        text: {
          en: 'A column beside your inventory. Untick a line or change a number, and search again.',
          pt: 'Uma coluna ao lado do inventário. Desmarque uma linha ou mude um número e busque de novo.'
        },
        image: {
          src: 'copy-column.webp',
          width: 640,
          height: 1600,
          alt: {
            en: 'The medium size: a column with the lines of the ring, a box and a number in each, and the rings for sale below',
            pt: 'O tamanho médio: uma coluna com as linhas do anel, cada uma com caixa de marcar e número, e embaixo os anéis à venda'
          }
        }
      },
      {
        id: 'full',
        name: { en: 'Full', pt: 'Completa' },
        text: {
          en: 'A large window: the lines of the item, and the ten cheapest ones for sale with what each has better or worse than yours.',
          pt: 'Uma janela grande: as linhas do item e os dez mais baratos à venda, com o que cada um tem de melhor ou pior que o seu.'
        },
        image: {
          src: 'copy-full.webp',
          width: 1600,
          height: 1307,
          phone: { src: 'copy-full-phone.webp', width: 900, height: 979 },
          alt: {
            en: 'The full size: a window with what counts for the price, and rings for sale from 4 Divine up, each with what is worse in red and what is better in green',
            pt: 'O tamanho completo: uma janela com o que conta no preço e anéis à venda a partir de 4 Divine, cada um com o que é pior em vermelho e o que é melhor em verde'
          }
        }
      }
    ],
    facts: [
      {
        en: '*No guessing.* If nothing for sale compares to your item, the card says “from” a price, or that it cannot tell.',
        pt: '*Sem chute.* Se nada à venda serve de comparação, o cartão diz “a partir de” um preço, ou que não sabe.'
      },
      {
        en: '*Not only gear.* It also works on waystones, tablets, relics and currency.',
        pt: '*Não só peças.* Também funciona em Pedras-guia (Waystones), Tábuas de mapa (Tablets), relíquias e moedas.'
      },
      {
        en: '*F9 brings it back.* Press it in the game to open the search for the last item you copied.',
        pt: '*F9 traz de volta.* Aperte no jogo para abrir a busca do último item que você copiou.'
      }
    ],
    note: {
      en: 'Play in Windowed Fullscreen.',
      pt: 'Use o jogo em janela sem borda.'
    },
    link: {
      href: '#item-values',
      text: { en: 'Read this before you use the prices', pt: 'Leia isto antes de usar os preços' }
    }
  },
  {
    id: 'playing',
    icon: 'playing',
    layout: 'center',
    title: { en: 'Playing', pt: 'Jogando' },
    headline: { en: 'Your next point *at a glance.*', pt: 'Seu próximo ponto *à vista.*' },
    text: {
      en: 'Your next passive point, the items you wear with their numbers, and how much is left to finish the build. In the endgame, it also shows how your last map went.',
      pt: 'O próximo ponto da árvore, as peças que você usa com os números delas e quanto falta para terminar a build. No endgame, mostra também como foi o seu último mapa.'
    },
    image: {
      src: 'playing.webp',
      width: 2000,
      height: 1250,
      phone: { src: 'playing-phone.webp', width: 900, height: 804 },
      // Where a ring lights up, in percentages of the picture. The last one is also where it zooms from.
      glow: [[25.1, 62.2]],
      phoneGlow: [[55.3, 96.8]],
      alt: {
        en: 'The Playing tab of the app: the next point to take, lit up on the tree, the items in use and the numbers of the character',
        pt: 'A aba Jogando do app: o próximo ponto a pegar, aceso na árvore, as peças em uso e os números do personagem'
      }
    }
  },
  {
    id: 'bring',
    icon: 'bring',
    title: { en: 'Import your build', pt: 'Importar a build' },
    headline: {
      en: 'Drop the files. *It sorts them.*',
      pt: 'Solte os arquivos. *Ele põe em ordem.*'
    },
    text: {
      en: 'Download the stages of a guide on Maxroll and drop them all at once. The app puts them in level order and shows if levels are missing. A Path of Building link or code works too.',
      pt: 'Baixe as fases de um guia no Maxroll e solte todas de uma vez. O app põe em ordem de nível e mostra se falta algum nível. Link ou código do Path of Building também serve.'
    },
    image: {
      src: 'bring.webp',
      width: 1240,
      height: 1014,
      phone: { src: 'bring-phone.webp', width: 900, height: 736 },
      glow: [
        [93.4, 58],
        [93.4, 66.7],
        [93.4, 75.3],
        [93.4, 84]
      ],
      phoneGlow: [
        [90.6, 78],
        [90.6, 90.9]
      ],
      alt: {
        en: 'Importing a build: four files arrived and are in order, from level 1 to 100',
        pt: 'Importar a build: quatro arquivos chegaram e estão em ordem, do nível 1 ao 100'
      }
    }
  },
  {
    id: 'leveling',
    icon: 'otherWay',
    title: { en: 'Leveling', pt: 'Leveling' },
    headline: {
      en: 'The campaign, *one step at a time.*',
      pt: 'A campanha, *um passo de cada vez.*'
    },
    text: {
      en: 'The app turns your build into a guide for the campaign: what to pick up, and when to change gear and gems. No spoilers until you ask for them.',
      pt: 'O app transforma a sua build em um guia da campanha: o que pegar e quando trocar peças e gemas. Sem spoilers até você pedir.'
    },
    image: {
      src: 'leveling.webp',
      width: 1240,
      height: 1014,
      glow: [[13.7, 83.4]],
      alt: {
        en: 'The Leveling tab: a traveler with a lantern on the road of the act, and the next step, to use Comet in place of Spark',
        pt: 'A aba Leveling: um viajante com uma lanterna na estrada do ato e o próximo passo, usar Comet no lugar de Spark'
      }
    }
  },
  {
    id: 'tree',
    icon: 'tree',
    layout: 'tree',
    title: { en: 'Tree', pt: 'Árvore' },
    headline: { en: 'One tree. *Two weapon sets.*', pt: 'Uma árvore. *Dois conjuntos.*' },
    text: {
      en: 'The path of the build, with a color and a shape for each weapon set: a blue diamond for set 1, a gold hexagon for set 2. One click puts the build in the tree planner inside the game, and the app keeps it up to date.',
      pt: 'O caminho da build, com uma cor e uma forma para cada conjunto de armas: losango azul no 1, hexágono dourado no 2. Um clique leva a build para o planejador da árvore dentro do jogo, e o app a mantém em dia.'
    },
    image: {
      src: 'tree.webp',
      width: 1500,
      height: 1103,
      phone: { src: 'tree-phone.webp', width: 900, height: 726 },
      glow: [
        [25.4, 53],
        [77.6, 20.3],
        [38.4, 51.4]
      ],
      phoneGlow: [
        [28.1, 54.5],
        [87.5, 21],
        [42.9, 53.2]
      ],
      alt: {
        en: 'The passive tree with the path of the build, the points of set 1 in blue diamonds and the points of set 2 in gold hexagons',
        pt: 'A árvore de passivas com o caminho da build, os pontos do conjunto 1 em losangos azuis e os do conjunto 2 em hexágonos dourados'
      }
    }
  },
  {
    id: 'improve',
    icon: 'improve',
    title: { en: 'What to improve', pt: 'O que melhorar' },
    headline: { en: 'Find *upgrades.*', pt: 'Buscar *melhorias.*' },
    text: {
      en: 'One click gives you up to five steps, in order: what is wrong, what costs nothing and what to buy. The app does this math by itself, without AI.',
      pt: 'Um clique traz até cinco passos, em ordem: o que está errado, o que sai de graça e o que comprar. O app faz essas contas sozinho, sem IA.'
    },
    image: {
      src: 'improve.webp',
      width: 1240,
      height: 1014,
      phone: { src: 'improve-phone.webp', width: 900, height: 856 },
      glow: [[10.3, 86]],
      phoneGlow: [[57.7, 88.4]],
      alt: {
        en: 'The first step: raise cold and fire resistances, with what to look for in a ring and a button that opens the search',
        pt: 'O primeiro passo: subir as resistências a frio e a fogo, com o que procurar em um anel e um botão que abre a busca'
      }
    }
  },
  {
    id: 'panel',
    icon: 'miniWindow',
    title: { en: 'Panel over the game', pt: 'Painel por cima do jogo' },
    headline: { en: 'Press F6. *Keep playing.*', pt: 'Aperte F6. *Continue jogando.*' },
    text: {
      en: 'The last item you copied, what Divine and Chaos are worth, your other copied items, most expensive first, and your next tree point. Play in Windowed Fullscreen.',
      pt: 'O último item copiado, quanto valem o Divine e o Chaos, os outros itens que você copiou, do mais caro ao mais barato, e o próximo ponto da árvore. Use o jogo em janela sem borda.'
    },
    image: {
      src: 'panel.webp',
      width: 720,
      height: 1012,
      alt: {
        en: 'The F6 panel: a ring for 4 to 5 Divine, the currency rates, three items copied before and the next tree point',
        pt: 'O painel do F6: um anel de 4 a 5 Divine, a cotação das moedas, três itens copiados antes e o próximo ponto da árvore'
      }
    }
  },
  {
    id: 'atlas',
    icon: 'atlas',
    layout: 'map',
    title: { en: 'Atlas', pt: 'Atlas' },
    headline: { en: 'Chart your *Atlas route.*', pt: 'Trace sua *rota no Atlas.*' },
    text: {
      en: 'The map shows the next point and which option to pick. Breach, Delirium, Ritual and the others have routes too. For the Atlas masters, it shows the four options worth taking from each and which one comes next.',
      pt: 'O mapa mostra o próximo ponto e qual opção escolher. Fenda, Delírio, Ritual e as outras também têm rota. Nos mestres do Atlas, ele mostra as quatro opções que valem a pena em cada um e qual vem a seguir.'
    },
    image: {
      src: 'atlas.webp',
      width: 1500,
      height: 1037,
      phone: { src: 'atlas-phone.webp', width: 900, height: 720 },
      glow: [
        [28.3, 62],
        [79.6, 56.3]
      ],
      phoneGlow: [[65, 70.6]],
      alt: {
        en: 'The Atlas tab: the next point of the route, and the advice to choose option number 3',
        pt: 'A aba Atlas: o próximo ponto da rota e o conselho de escolher a opção 3'
      }
    }
  },
  {
    id: 'build',
    icon: 'build',
    title: { en: 'Build', pt: 'Build' },
    headline: { en: 'What is left to change?', pt: 'O que falta trocar?' },
    text: {
      en: 'What you wear and what the build asks for, for both weapon sets, with a mark on each item left to change.',
      pt: 'O que você usa e o que a build pede, nos dois conjuntos de armas, com uma marca em cada peça que falta trocar.'
    }
  },
  {
    id: 'item-filter',
    icon: 'filter',
    title: { en: 'Item filter', pt: 'Filtro de itens' },
    headline: { en: 'What should I pick up?', pt: 'O que eu pego do chão?' },
    text: {
      en: 'The newest NeverSink filter picks what shows on the ground, and what your build is looking for stands out.',
      pt: 'O filtro NeverSink mais novo escolhe o que aparece no chão, e o que a sua build procura ganha destaque.'
    }
  },
  {
    id: 'report',
    icon: 'bug',
    title: { en: 'Report a problem', pt: 'Relatar um problema' },
    headline: { en: 'Something went wrong?', pt: 'Algo deu errado?' },
    text: {
      en: 'Press the bug button in the app and tell us. You read the whole report before it goes.',
      pt: 'Aperte o botão de bug no app e conte para a gente. Você lê o relato inteiro antes de ele sair.'
    }
  }
]
