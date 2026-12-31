import type { LevelingText } from '../../../../shared/poe2/leveling'

const both = (pt: string, en: string): LevelingText => ({ pt, en })
const SPIRIT = (n: number): LevelingText => both(`+${n} Spirit`, `+${n} Spirit`)

/** The bonuses of the campaign in the few words that fit the road, by their step's id. */
const BONUSES: Readonly<Record<string, LevelingText>> = {
  'a1-frio': both('+10% de frio', '+10% cold'),
  'a1-spirit': SPIRIT(30),
  'a1-vida': both('+20 de vida', '+20 life'),
  'a2-charm': both('+1 vaga de charm', '+1 charm slot'),
  'a2-raio': both('+10% elétrico', '+10% lightning'),
  'a3-veneno': both('Um bônus à escolha', 'A bonus to choose'),
  'a3-fogo': both('+10% de fogo', '+10% fire'),
  'a3-spirit': SPIRIT(30),
  'a4-mana': both('+5% de mana', '+5% mana'),
  'a4-frasco': both('Frascos mais fortes', 'Stronger flasks'),
  'a4-licao': both('Uma defesa à escolha', 'A defence to choose'),
  'a4-tat-raio': both('Destreza ou elétrico', 'Dexterity or lightning'),
  'a4-tat-frio': both('Inteligência ou frio', 'Intelligence or cold'),
  'a4-tat-fogo': both('Força ou fogo', 'Strength or fire'),
  'a5-vida': both('+5% de vida', '+5% life'),
  'a5-spirit': SPIRIT(40),
  'fim-ponto': both('+1 ponto de arma', '+1 weapon point'),
  'fim-res': both('+5% nos três elementos', '+5% to all three elements'),
  'fim-spirit': SPIRIT(10),
  'fim-vida': both('+5% de vida e mana', '+5% life and mana')
}

const OPTIONS: Readonly<Record<string, LevelingText>> = {
  charges: both('Charms carregam mais rápido', 'Charms charge faster'),
  duration: both('Charms duram mais', 'Charms last longer'),
  stun: both('Menos atordoamento', 'Less stun'),
  ailments: both('Menos efeitos elementais', 'Fewer elemental ailments'),
  mana: both('Mana mais rápida', 'Faster mana'),
  'life-flasks': both('Frasco de vida', 'Life flask'),
  'mana-flasks': both('Frasco de mana', 'Mana flask'),
  'one-defence': both('Mais das três defesas', 'More of all three defences'),
  'mixed-defence': both('Defesa contra elementos', 'Defence against elements'),
  dexterity: both('+5 de Destreza', '+5 Dexterity'),
  intelligence: both('+5 de Inteligência', '+5 Intelligence'),
  strength: both('+5 de Força', '+5 Strength'),
  lightning: both('+5% elétrico', '+5% lightning'),
  cold: both('+5% de frio', '+5% cold'),
  fire: both('+5% de fogo', '+5% fire')
}

const POINTS = both('+2 pontos de arma', '+2 weapon points')

export const shortBonus = (step: { id: string; title: LevelingText }): LevelingText =>
  BONUSES[step.id.replace(/^bonus\//, '')] ?? (/-pontos-\d$/.test(step.id) ? POINTS : step.title)

export const shortOption = (option: { id: string; gives: LevelingText }): LevelingText =>
  OPTIONS[option.id] ?? option.gives
