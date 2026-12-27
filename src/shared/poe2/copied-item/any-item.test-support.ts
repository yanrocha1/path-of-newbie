// An invented item of each other kind that nobody wears.
import { inEnglish, inPortuguese, item, type Both } from './game-text.test-support'

const WAYSTONE_USE = {
  en: 'Can be used in a Map Device, allowing you to enter a Map. Waystones can only be used once.',
  pt: 'Pode ser usada em um Dispositivo de Mapas, permitindo que você entre em um mapa. Pedras-guia só podem ser usadas uma vez.'
}
export const UNWORN_ITEMS = {
  waystone: {
    en: item(
      inEnglish('Waystones', 'Rare', 'Pretend Route', 'Waystone (Tier 15)'),
      ['Waystone Tier: 15', 'Revives Available: 3', 'Waystone Drop Chance: +45% (augmented)'],
      ['Item Level: 80'],
      [
        '25% increased Quantity of Items found in Map',
        'Monsters deal 28% of Damage as Extra Cold',
        'Players are Cursed with Enfeeble'
      ],
      [WAYSTONE_USE.en]
    ),
    pt: item(
      inPortuguese('Pedras-guia', 'Raro', 'Rota Inventada', 'Pedra-guia (Nível 15)'),
      [
        'Nível da Pedra-guia: 15',
        'Renascimentos Disponíveis: 3',
        // The name seen on the official site; "Chance de Queda de Pedra-guia" is taken too.
        'Chance de obtenção de Pedra-guia: +45% (augmented)'
      ],
      ['Nível do Item: 80'],
      [
        'Quantidade de itens encontrados no mapa aumentada em 25%',
        'Monstros causam 28% do dano como dano de frio adicional'
      ],
      [WAYSTONE_USE.pt]
    )
  },
  currency: {
    en: item(
      inEnglish('Stackable Currency', 'Currency', 'Orb of Alchemy'),
      ['Stack Size: 7/20'],
      ['Upgrades a Normal item to a Rare item with 4 modifiers'],
      [
        'Right click this item then left click a normal item to apply it.',
        'Shift click to unstack.'
      ]
    ),
    pt: item(
      inPortuguese('Moedas Empilháveis', 'Moeda', 'Orbe da Alquimia'),
      ['Tamanho da Pilha: 7/20'],
      ['Transforma um item Normal em um item Raro com 4 modificadores'],
      ['Clique com o botão direito neste item e depois com o esquerdo em um item normal.']
    )
  },
  essence: {
    en: item(
      inEnglish('Stackable Currency', 'Currency', 'Greater Essence of the Body'),
      ['Stack Size: 2/10'],
      ['Upgrades a Magic item to a Rare item, adding a guaranteed modifier'],
      ['Belt, Body Armour: +100 to maximum Life'],
      ['Right click this item then left click a magic item to apply it.']
    ),
    pt: item(
      inPortuguese('Moedas Empilháveis', 'Moeda', 'Essência Maior do Corpo'),
      ['Tamanho da Pilha: 2/10'],
      ['Transforma um item Mágico em um item Raro, com um modificador garantido'],
      ['Clique com o botão direito neste item e depois com o esquerdo em um item mágico.']
    )
  },
  rune: {
    en: item(
      inEnglish('Augment', 'Currency', 'Greater Iron Rune'),
      ['Stack Size: 3/10'],
      [
        'Martial Weapon: 18% increased Physical Damage',
        'Armour: 18% increased Armour, Evasion and Energy Shield'
      ],
      ['Place into an empty Augment Socket in a Martial Weapon or Armour to apply its effect.']
    ),
    pt: item(
      inPortuguese('Aprimoramento', 'Moeda', 'Runa de Ferro Maior'),
      ['Tamanho da Pilha: 3/10'],
      ['Arma Marcial: Dano físico aumentado em 18%', 'Armadura: Armadura aumentada em 18%'],
      ['Coloque em um encaixe vazio de uma arma marcial ou armadura para aplicar o efeito.']
    )
  },
  omen: {
    en: item(
      inEnglish('Omen', 'Currency', 'Omen of Sinistral Alchemy'),
      ['Stack Size: 1/10'],
      [
        'While this item is active in your inventory your next Orb of Alchemy will result in the maximum number of prefix modifiers'
      ],
      ['Right click this item in your inventory to set it to be active.']
    ),
    pt: item(
      inPortuguese('Presságio', 'Moeda', 'Presságio da Alquimia Sinistra'),
      ['Tamanho da Pilha: 1/10'],
      ['Enquanto este item estiver ativo, o seu próximo Orbe da Alquimia dá o máximo de prefixos'],
      ['Clique com o botão direito neste item no inventário para ativá-lo.']
    )
  },
  fragment: {
    en: item(
      inEnglish('Map Fragments', 'Normal', 'Simulacrum'),
      ['Item Level: 80'],
      ['Can be used in a personal Map Device to open a pretend encounter.']
    ),
    pt: item(
      inPortuguese('Fragmentos de Mapas', 'Normal', 'Simulacro'),
      ['Nível do Item: 80'],
      ['Pode ser usado em um Dispositivo de Mapas pessoal para abrir um encontro inventado.']
    )
  },
  breachstone: {
    en: item(
      inEnglish('Breachstones', 'Normal', 'Pretend Breachstone'),
      ['Item Level: 80'],
      ['Travel to a pretend domain by using this item in a personal Map Device.']
    ),
    pt: item(
      inPortuguese('Pedras de Fenda', 'Normal', 'Pedra de Fenda Inventada'),
      ['Nível do Item: 80'],
      ['Viaje a um domínio inventado usando este item em um Dispositivo de Mapas pessoal.']
    )
  },
  logbook: {
    en: item(
      inEnglish('Expedition Logbooks', 'Normal', 'Expedition Logbook'),
      ['Item Level: 79'],
      ['Take this item to a pretend sailor to open portals to an expedition.']
    ),
    pt: item(
      inPortuguese('Diários da Expedição', 'Normal', 'Diário da Expedição'),
      ['Nível do Item: 79'],
      ['Leve este item a um marinheiro inventado para abrir portais para uma expedição.']
    )
  },
  relic: {
    en: item(
      inEnglish('Relics', 'Magic', 'Pretend Urn Relic of the Fox'),
      ['Item Level: 60'],
      ['12% increased maximum Honour'],
      ['Place this item on the Relic Altar at the start of the Trial.']
    ),
    pt: item(
      inPortuguese('Relíquias', 'Mágico', 'Relíquia Urna da Raposa'),
      ['Nível do Item: 60'],
      ['Honra máxima aumentada em 12%'],
      ['Coloque este item no Altar de Relíquias no começo da Provação.']
    )
  },
  gem: {
    en: item(
      inEnglish('Skill Gems', 'Gem', 'Spark'),
      [
        'Spell, Projectile, Duration, Lightning',
        'Level: 14',
        'Mana Cost: 31',
        'Cast Time: 0.70 sec'
      ],
      ['Requires: Level 52, 120 Int'],
      ['Launches unpredictable sparks that move randomly until they hit an enemy or expire.'],
      ['Deals 10 to 180 Lightning Damage'],
      ['Skills can be managed in the Skills Panel.']
    ),
    pt: item(
      inPortuguese('Gemas de Habilidade', 'Gema', 'Centelha'),
      ['Magia, Projétil, Duração, Eletricidade', 'Nível: 14', 'Custo de Mana: 31'],
      ['Requer: Nível 52, 120 Int'],
      ['Lança faíscas imprevisíveis que se movem ao acaso até atingir um inimigo ou sumir.'],
      ['Causa de 10 a 180 de dano elétrico']
    )
  },
  supportGem: {
    en: item(
      inEnglish('Support Gems', 'Gem', 'Controlled Destruction'),
      ['Support, Attack, Spell', 'Category: Destruction'],
      ['Requires: +5 Int'],
      ['Supports skills that hit enemies, making them unable to deal critical hits.'],
      ['Supported Skills deal 25% more Spell Damage']
    ),
    pt: item(
      inPortuguese('Gemas de Reforço', 'Gema', 'Destruição Controlada'),
      ['Reforço, Ataque, Magia'],
      ['Requer: +5 Int'],
      ['Reforça habilidades que atingem inimigos, sem poderem causar golpes críticos.']
    )
  },
  uncutGem: {
    en: item(
      inEnglish('Uncut Skill Gems', 'Currency', 'Uncut Skill Gem'),
      ['Level: 14'],
      ['Creates a Skill Gem or Level an existing gem to level 14'],
      ['Right Click to engrave a Skill Gem.']
    ),
    pt: item(
      inPortuguese('Gemas de Habilidade Brutas', 'Moeda', 'Gema de Habilidade Bruta'),
      ['Nível: 14'],
      ['Cria uma Gema de Habilidade ou eleva uma gema existente ao nível 14'],
      ['Clique com o botão direito para lapidar uma Gema de Habilidade.']
    )
  },
  quest: {
    en: item(inEnglish('Quest Items', 'Quest', 'Pretend Old Key'), [
      'A rusty key of a door that was never built.'
    ]),
    pt: item(inPortuguese('Itens de Missão', 'Missão', 'Chave Velha Inventada'), [
      'Uma chave enferrujada de uma porta que nunca existiu.'
    ])
  },
  unknown: {
    en: item(
      inEnglish('Pretend Gadgets', 'Normal', 'Pretend Gadget'),
      ['Item Level: 12'],
      ['Does something the app was never told about.']
    ),
    pt: item(
      inPortuguese('Engenhocas Inventadas', 'Normal', 'Engenhoca Inventada'),
      ['Nível do Item: 12'],
      ['Faz algo que nunca contaram para o app.']
    )
  }
} as const satisfies Record<string, Both>
