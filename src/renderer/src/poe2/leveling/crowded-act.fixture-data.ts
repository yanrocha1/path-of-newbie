import { CAMPAIGN } from '../../../../shared/poe2/leveling'
import type { LevelingActId, LevelingStep, LevelingText } from '../../../../shared/poe2/leveling'

export const both = (pt: string, en: string): LevelingText => ({ pt, en })
export const guide = (act: LevelingActId, id: string, level: number) =>
  ({ state: 'later', why: null, act, id, level, from: 'guide' }) as const

/** An act with as much as a guide of many stages puts in one, with the longest names of the game. */
export const crowd = (
  act: LevelingActId,
  level = CAMPAIGN.acts[act - 1]?.from ?? 1
): readonly LevelingStep[] =>
  [
    'Cast on Elemental Ailment',
    "Candlemaker's Incinerate",
    'Cast on Melee Stun',
    'Hailstorm Rounds',
    'Lightning Arrow'
  ].flatMap((name, at): readonly LevelingStep[] => [
    { ...guide(act, `cg${at}`, level + at), kind: 'gem', gem: name, instead: null },
    {
      ...guide(act, `cs${at}`, level + at),
      kind: 'support',
      gem: 'Measured Ammo Conservation',
      skill: name,
      instead: 'Magnified Area II'
    },
    { ...guide(act, `cp${at}`, level + at), kind: 'points', take: 23, back: 18 },
    {
      ...guide(act, `ci${at}`, level + at),
      kind: 'piece',
      slot: at % 2 === 0 ? 'offhand' : 'weapon',
      unique: at === 1 ? 'Mask of the Stitched Demon' : null,
      base: 'Runeforged Dunerunner Sandals',
      lookFor: [
        both('resistência a dano elétrico', 'lightning resistance'),
        both('chance de acerto crítico', 'critical hit chance'),
        both('velocidade de ataque', 'attack speed'),
        both('nível de gemas de chaos', 'level of chaos gems')
      ],
      why: both(
        'A partir daqui o dano sobe muito, e com as duas armas trocadas de uma vez só os pontos devolvidos já servem para o novo caminho da árvore, sem gastar ouro à toa.',
        'From here on the damage goes up a lot, and with both weapons changed at once the points given back already serve the new way of the tree, with no gold wasted.'
      )
    }
  ])
