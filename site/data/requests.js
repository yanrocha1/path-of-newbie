// What people can ask the AI, one entry per request, in order. How to add one: site/README.md
// Only requests the AI of the app has a tool for (src/main/poe2/*/tool-list.ts), and a real screen of the app as the result.
// `numbers` (optional) shows what changed, large: the values have to be the ones in the picture.
export const requests = [
  {
    id: 'weapon',
    ask: {
      en: 'What if I use a staff instead of my wand?',
      pt: 'E se eu usar um cajado no lugar da varinha?'
    },
    reply: {
      en: 'I tried it on a copy of your build. You hit harder, but you can take less.',
      pt: 'Testei em uma cópia da sua build. Você bate mais forte, mas aguenta menos.'
    },
    numbers: [
      {
        name: { en: 'Damage', pt: 'Dano' },
        before: { en: '4,180', pt: '4.180' },
        after: { en: '5,390', pt: '5.390' },
        change: { en: '+1,210', pt: '+1.210' }
      },
      {
        name: { en: 'Energy shield', pt: 'Escudo de energia' },
        before: { en: '647', pt: '647' },
        after: { en: '462', pt: '462' },
        change: { en: '−185', pt: '−185' }
      }
    ],
    image: {
      src: 'ask-weapon.webp',
      width: 1184,
      height: 740,
      phone: { src: 'ask-weapon-phone.webp', width: 800, height: 320 },
      alt: {
        en: 'The numbers before and after: damage from 4,180 to 5,390, energy shield from 647 to 462',
        pt: 'Os números de antes e depois: o dano de 4.180 para 5.390, o escudo de energia de 647 para 462'
      }
    }
  },
  {
    id: 'shopping',
    ask: {
      en: 'I have 80 Exalted. What do I buy first?',
      pt: 'Tenho 80 Exalted. O que eu compro primeiro?'
    },
    reply: {
      en: 'The second ring, for 24 Exalted: it closes your fire resistance. Then a wand for up to 40 and boots for up to 16. You do the buying.',
      pt: 'O segundo anel, por 24 Exalted: ele fecha a sua resistência a fogo. Depois, varinha por até 40 e botas por até 16. Quem compra é você.'
    },
    numbers: [
      {
        name: { en: 'Fire resistance', pt: 'Resistência a fogo' },
        before: { en: '58%', pt: '58%' },
        after: { en: '75%', pt: '75%' },
        change: { en: '+17%', pt: '+17%' }
      },
      {
        name: { en: 'Life', pt: 'Vida' },
        before: { en: '1,284', pt: '1.284' },
        after: { en: '1,342', pt: '1.342' },
        change: { en: '+58', pt: '+58' }
      }
    ],
    image: {
      src: 'ask-shop.webp',
      width: 1400,
      height: 875,
      phone: { src: 'ask-shop-phone.webp', width: 800, height: 588 },
      alt: {
        en: 'The shopping list in the app: a ring for 24 Exalted, life from 1,284 to 1,342 and fire resistance from 58% to 75%',
        pt: 'A lista de compras no app: um anel de 24 Exalted, a vida de 1.284 para 1.342 e a resistência a fogo de 58% para 75%'
      }
    }
  },
  {
    id: 'campaign',
    ask: {
      en: 'I got to act 4. What do I change?',
      pt: 'Cheguei no ato 4. O que eu troco?'
    },
    reply: {
      en: 'At level 45, Comet takes the place of Spark. Keep Orb of Storms and Flame Wall. The rest of the act is in the list.',
      pt: 'No nível 45, Comet entra no lugar de Spark. Orb of Storms e Flame Wall continuam. O resto do ato está na lista.'
    },
    image: {
      src: 'ask-campaign.webp',
      width: 1400,
      height: 875,
      phone: { src: 'ask-campaign-phone.webp', width: 800, height: 364 },
      alt: {
        en: 'The list of the act: Comet in, Spark out, and the gear and flasks to look for',
        pt: 'A lista do ato: entra Comet, sai Spark, e as peças e frascos para procurar'
      }
    }
  },
  {
    id: 'atlas-route',
    ask: {
      en: 'Make me a Breach route in the Atlas.',
      pt: 'Monte uma rota de Fenda no Atlas.'
    },
    reply: {
      en: 'Done: 32 points, in order, starting from the ones you already have. The next one is lit on the map.',
      pt: 'Pronto: 32 pontos, em ordem, a partir dos que você já tem. O próximo está aceso no mapa.'
    },
    image: {
      src: 'ask-atlas.webp',
      width: 1400,
      height: 875,
      phone: { src: 'ask-atlas-phone.webp', width: 900, height: 580 },
      alt: {
        en: 'The Breach route on the map: point 6 lit, and the next ones listed beside it',
        pt: 'A rota de Fenda no mapa: o ponto 6 aceso e os próximos em uma lista ao lado'
      }
    }
  },
  {
    id: 'clean-ground',
    ask: {
      en: 'Too much stuff on the ground. Can you clean it up?',
      pt: 'Tem coisa demais no chão. Dá para limpar?'
    },
    reply: {
      en: 'The filter now hides more. What your build looks for and what has value still show.',
      pt: 'O filtro agora esconde mais. O que a sua build procura e o que tem valor continuam aparecendo.'
    },
    image: {
      src: 'ask-filter.webp',
      width: 1300,
      height: 802,
      alt: {
        en: 'The item filter settings, with how much to hide at the fifth of six steps',
        pt: 'Os ajustes do filtro de itens, com o quanto esconder na quinta de seis etapas'
      }
    }
  }
]
