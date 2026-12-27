import { useState } from 'react'
import type { ItemSlot } from '../../../../shared/poe2/highlight-targets'
import type { IconName } from '../shell/Icon'
import type { ImageName } from '../shell/item-images'

// Names of gems, pieces, maps and bosses are all invented; the pictures only stand for them.

export type Moment = 'act' | 'spoilers' | 'over' | 'none'

type Common = {
  id: string
  name: string
  /** The app saw it in the game, so nobody has to mark it. */
  seen?: boolean
  done?: boolean
}
export type Bonus = Common & {
  is: 'bonus'
  icon: IconName
  map: string
  boss: string
  act?: string
}
export type GemStep = Common & {
  is: 'gem'
  gem: string
  image: ImageName
  support: boolean
  when: string
}
export type PieceStep = Common & {
  is: 'piece'
  slot: ItemSlot
  image: ImageName
  when: string
}
export type Step = Bonus | GemStep | PieceStep

const ACT_STEPS: readonly Step[] = [
  {
    is: 'bonus',
    id: 'points-1',
    name: '+2 pontos',
    icon: 'tree',
    map: 'Vale Partido',
    boss: 'Colosso de Barro',
    seen: true,
    done: true
  },
  {
    is: 'gem',
    id: 'echo',
    name: 'Eco',
    gem: 'Chaos Attunement',
    image: 'Chaos_Attunement',
    support: true,
    when: 'Nv 18',
    done: true
  },
  {
    is: 'piece',
    id: 'helmet',
    name: 'Elmo',
    slot: 'helmet',
    image: 'Magus_Tiara',
    when: 'Nv 20',
    seen: true,
    done: true
  },
  {
    is: 'bonus',
    id: 'cold',
    name: '+10% de gelo',
    icon: 'cold',
    map: 'Poço das Cinzas',
    boss: 'Irmãs do Sal',
    done: true
  },
  {
    is: 'bonus',
    id: 'spirit',
    name: '+30 de Spirit',
    icon: 'spirit',
    map: 'Cripta do Eco',
    boss: 'Guardiã de Vidro'
  },
  {
    is: 'gem',
    id: 'aura',
    name: 'Aura Fria',
    gem: 'Withering Presence',
    image: 'Withering_Presence',
    support: false,
    when: '30 Spirit'
  },
  {
    is: 'piece',
    id: 'offhand',
    name: 'Cetro',
    slot: 'offhand',
    image: 'Oracular_Focus',
    when: 'Nv 24'
  },
  {
    is: 'bonus',
    id: 'points-2',
    name: '+2 pontos',
    icon: 'tree',
    map: 'Torre Inclinada',
    boss: 'Arauto Cego'
  },
  {
    is: 'gem',
    id: 'haste',
    name: 'Pressa',
    gem: 'Rapid Casting II',
    image: 'Rapid_Casting_II',
    support: true,
    when: 'Nv 26'
  }
]

const ENDGAME_STEPS: readonly Step[] = [
  {
    is: 'piece',
    id: 'ring1',
    name: 'Anel',
    slot: 'ring1',
    image: 'Sapphire_Ring',
    when: 'Nv 64',
    seen: true,
    done: true
  },
  {
    is: 'piece',
    id: 'amulet',
    name: 'Amuleto',
    slot: 'amulet',
    image: 'Solar_Amulet',
    when: 'Nv 65'
  },
  {
    is: 'gem',
    id: 'haste',
    name: 'Sopro',
    gem: 'Second Wind III',
    image: 'Second_Wind_III',
    support: true,
    when: 'Nv 66'
  },
  {
    is: 'piece',
    id: 'body',
    name: 'Túnica',
    slot: 'body',
    image: 'Vile_Robe',
    when: 'Nv 68'
  },
  {
    is: 'bonus',
    id: 'left',
    name: '+10% de raio',
    icon: 'lightning',
    map: 'Farol Submerso',
    boss: 'Rainha das Marés',
    act: 'Ato 3'
  }
]

export type Support = { step?: string; name: string; gem: string; image: ImageName }
export type Skill = Support & { supports: readonly Support[] }

const support = (name: string, image: ImageName, step?: string): Support => ({
  name,
  image,
  gem: image.replaceAll('_', ' '),
  step
})

const skillsOf = (last: string): readonly Skill[] => [
  {
    ...support('Dreno', 'Essence_Drain'),
    supports: [
      support('Eco', 'Chaos_Attunement', 'echo'),
      support('Fúria', 'Controlled_Destruction'),
      support(last, last === 'Pressa' ? 'Rapid_Casting_II' : 'Second_Wind_III', 'haste')
    ]
  },
  {
    ...support('Praga', 'Contagion'),
    supports: [support('Área', 'Magnified_Area_II'), support('Duração', 'Prolonged_Duration_II')]
  },
  {
    ...support('Aura Fria', 'Withering_Presence', 'aura'),
    supports: [support('Peso', 'Heightened_Curse')]
  }
]

export type Act = { id: string; short: string; name: string; state: 'done' | 'now' | 'later' }
const ACTS = ['Ato 1', 'Ato 2', 'Ato 3', 'Ato 4', 'Ato 5', 'Endgame']

export type Leveling = {
  moment: Moment
  over: boolean
  level: number
  title: string
  steps: readonly Step[]
  next: Step | null
  doneCount: number
  isDone: (id: string | undefined) => boolean
  toggle: (id: string) => void
  spoilers: boolean
  setSpoilers: (on: boolean) => void
  skills: readonly Skill[]
  acts: readonly Act[]
}

export const levelAt = (moment: Moment): number => (moment === 'over' ? 65 : 22)

export function useLeveling(moment: Moment): Leveling {
  const over = moment === 'over'
  const steps = over ? ENDGAME_STEPS : ACT_STEPS
  const [done, setDone] = useState<ReadonlySet<string>>(
    () => new Set(steps.filter((step) => step.done).map(({ id }) => id))
  )
  const [spoilers, setSpoilers] = useState(moment === 'spoilers')
  const now = moment === 'none' ? -1 : over ? ACTS.length - 1 : 1
  return {
    moment,
    over,
    level: levelAt(moment),
    title: over ? 'Endgame' : 'Ato 2',
    steps,
    next: steps.find(({ id }) => !done.has(id)) ?? null,
    doneCount: steps.filter(({ id }) => done.has(id)).length,
    // What is no step here was in use before it.
    isDone: (id) =>
      moment === 'none' || !steps.some((step) => step.id === id) || done.has(id ?? ''),
    toggle: (id) =>
      setDone((before) => {
        const after = new Set(before)
        if (!after.delete(id)) {
          after.add(id)
        }
        return after
      }),
    spoilers,
    setSpoilers,
    skills: skillsOf(over ? 'Sopro' : 'Pressa'),
    acts: ACTS.map((name, at) => ({
      id: name,
      name,
      short: at === ACTS.length - 1 ? '' : String(at + 1),
      state: at < now ? 'done' : at === now ? 'now' : 'later'
    }))
  }
}
