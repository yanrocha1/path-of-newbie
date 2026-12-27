/** What a step of the campaign asks for, without a name of the game: only what its table says. */
export type StepClue =
  | 'boss'
  | 'boss-optional'
  | 'boss-on-the-way'
  | 'delivery'
  | 'favor'
  | 'search'
  | 'visit'
  | 'test'
  | 'talk'
  | 'encounters'

const CLUES: Readonly<Record<string, StepClue>> = {
  'bonus/a1-frio': 'boss-optional',
  'bonus/a1-pontos-1': 'boss-optional',
  'bonus/a1-spirit': 'boss',
  'bonus/a1-pontos-2': 'delivery',
  'bonus/a1-vida': 'boss',
  'bonus/a2-pontos-1': 'boss-optional',
  'bonus/a2-charm': 'search',
  'bonus/a2-pontos-2': 'delivery',
  'bonus/a2-raio': 'visit',
  'bonus/a3-pontos-1': 'boss-optional',
  'bonus/a3-veneno': 'delivery',
  'bonus/a3-fogo': 'boss-optional',
  'bonus/a3-spirit': 'boss-optional',
  'bonus/a3-pontos-2': 'search',
  'bonus/a4-pontos-1': 'boss',
  'bonus/a4-mana': 'visit',
  'bonus/a4-frasco': 'search',
  'bonus/a4-licao': 'boss-optional',
  'bonus/a4-tat-raio': 'test',
  'bonus/a4-tat-frio': 'test',
  'bonus/a4-tat-fogo': 'test',
  'bonus/a4-pontos-2': 'boss',
  'bonus/a5-vida': 'favor',
  'bonus/a5-pontos-1': 'boss-optional',
  // The main quest never sends anybody there.
  'bonus/a5-spirit': 'boss-optional',
  'bonus/a5-pontos-2': 'boss-optional',
  'bonus/a6-pontos-1': 'boss-on-the-way',
  'bonus/a6-pontos-2': 'talk',
  'bonus/fim-ponto': 'encounters',
  'bonus/fim-res': 'encounters',
  'bonus/fim-spirit': 'encounters',
  'bonus/fim-vida': 'encounters',
  'ascendancy/2': 'test',
  'ascendancy/4': 'test',
  'ascendancy/6': 'test',
  'ascendancy/8': 'test'
}

/** Null when nobody knows. */
export const clueOf = (step: string): StepClue | null => CLUES[step] ?? null
