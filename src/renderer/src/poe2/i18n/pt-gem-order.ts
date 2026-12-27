import type { GemWhy } from '../../../../shared/poe2/gem-order'

/** The order of the gems on the Build tab, and what the hint says of the uncut gem. */
export const ptGemOrder = {
  gemOrderNote: 'sugestão do app',
  gemRaiseFirst: 'Suba primeiro',
  gemNextSupport: 'Próximo suporte',
  gemNoRaise: 'Nenhuma gema por agora',
  gemAllPlaced: 'Todos já colocados',
  gemNoSupportYet: 'Nenhum por agora',
  gemSupportIn: 'em {skill}',
  gemPlaced: 'Já coloquei',
  gemMark: 'Já coloquei {name}, o {n}º suporte',
  gemLater: 'para depois, nível {n}',
  gemSameSupports: 'Os mesmos suportes de {name}',
  gemPlace: 'Prioridade {n}',

  gemUncut: '{gem} nível {n}',
  gemUncutUp: '{gem} acima do nível atual',
  tipUncut: 'Precisa de {gem} nível {n}',
  tipFamily: 'Da mesma família: {list}',
  tipFamilyLevel: '{name} (nível {n})',
  tipFamilyThis: '{name} (esta)',
  tipFamilyThisLevel: '{name} (esta, nível {n})',

  gemWhyMain: 'Seu dano principal',
  gemWhyMainSkill: 'Sua skill principal',
  gemWhyMainAscendancy: 'Principal, vem da ascensão',
  gemWhyMainItem: 'Principal, vem de um item',
  gemWhyStartsMain: 'Faz a principal funcionar',
  gemWhyAuthorMain: 'Principal, diz o guia',
  gemWhyBoss: 'Para chefe',
  gemWhyCounted: 'Conta no seu dano',
  gemWhyMoreMinions: 'Mais minions',
  gemWhyMoreDamage: 'Mais dano',
  gemWhyUsesSkills: 'Usa outras skills',
  gemWhyWeakens: 'Enfraquece o inimigo',
  gemWhyEffect: 'Vale pelo efeito',
  gemWhyGuard: 'Sua defesa',
  gemWhyMove: 'Seu movimento',
  gemWhyAscendancy: 'Vem da ascensão',
  gemWhyItem: 'Vem de um item'
}

/** Being turned off is already said beside the gem. */
export const GEM_WHY: Readonly<Record<Exclude<GemWhy, 'off'>, keyof typeof ptGemOrder>> = {
  main: 'gemWhyMain',
  'main-skill': 'gemWhyMainSkill',
  'main-ascendancy': 'gemWhyMainAscendancy',
  'main-item': 'gemWhyMainItem',
  'starts-main': 'gemWhyStartsMain',
  'author-main': 'gemWhyAuthorMain',
  boss: 'gemWhyBoss',
  counted: 'gemWhyCounted',
  'more-minions': 'gemWhyMoreMinions',
  'more-damage': 'gemWhyMoreDamage',
  'uses-skills': 'gemWhyUsesSkills',
  weakens: 'gemWhyWeakens',
  effect: 'gemWhyEffect',
  guard: 'gemWhyGuard',
  move: 'gemWhyMove',
  ascendancy: 'gemWhyAscendancy',
  item: 'gemWhyItem'
}
