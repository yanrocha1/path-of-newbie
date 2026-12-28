// Invented options for the choice points of the main tree, with the sizes the real ones have. The
// app's Atlas does not bring them yet.
import {
  readAtlasPackage,
  type AtlasPackage,
  type AtlasPlan
} from '../../../../../../shared/poe2/atlas'
import { recommendedPlan } from '../../../../../../shared/poe2/atlas-tools/ready-routes'
import type { AtlasByLanguage } from '../../../../../../shared/poe2/atlas/atlas-ipc'
import enText from '../../../../../../../resources/poe2-atlas/en.json?raw'
import ptText from '../../../../../../../resources/poe2-atlas/pt-BR.json?raw'

type Choice = { names: readonly string[]; choose: number; why: string }

/** The point of the pictures: eight options, some of them long. */
const ESSENCES = 26988
const EIGHT: Choice = {
  names: [
    'Greater/Perfect Essence of the Body and Greater/Perfect Essence of the Mind',
    'Greater/Perfect Essence of Enhancement and Greater/Perfect Essence of Alacrity',
    'Greater/Perfect Essence of Flames and Greater/Perfect Essence of Insulation',
    'Greater/Perfect Essence of Ice and Greater/Perfect Essence of Thawing',
    'Greater/Perfect Essence of Abrasion and Greater/Perfect Essence of Battle',
    'Greater/Perfect Essence of Ruin and Greater/Perfect Essence of Command',
    'Greater/Perfect Essence of Sorcery and Greater/Perfect Essence of Haste',
    'Greater/Perfect Essence of Electricity and Greater/Perfect Essence of Grounding'
  ],
  choose: 8,
  why: 'São as que mais gente procura para fazer anéis e botas.'
}
const THREE: Choice = {
  names: [
    'Tamanho do grupo aumentado em 5%',
    'Efetividade de monstros aumentada em 10%',
    'Raridade de itens encontrados aumentada em 15%'
  ],
  choose: 1,
  why: 'Mais monstros por mapa, sem deixar cada um mais forte.'
}
const TWO: Choice = {
  names: [
    'Chefes de mapas poderosos largam 1 item raro adicional',
    'Áreas com chefes de mapas poderosos contêm 2 grupos de monstros mágicos adicionais'
  ],
  choose: 2,
  why: 'Vale em todo mapa com chefe, mesmo com personagem novo.'
}
const RARITY = 64838

function choiceOf(id: number, place: number): Choice {
  return id === ESSENCES
    ? EIGHT
    : id === RARITY
      ? { ...THREE, choose: 3, why: 'O que os raros largam vale mais que mais um grupo.' }
      : place % 3 === 0
        ? TWO
        : THREE
}

type FileTree = { kind: string; nodes: { id: number; kind: string; options?: unknown }[] }

function withOptions(text: string): AtlasPackage {
  const file: { trees: FileTree[] } = JSON.parse(text)
  const choices = file.trees
    .filter(({ kind }) => kind === 'main')
    .flatMap(({ nodes }) => nodes.filter(({ kind }) => kind === 'choice'))
  for (const [place, node] of choices.entries()) {
    node.options = choiceOf(node.id, place).names.map((name, index) => ({
      id: `opcao-${index + 1}`,
      name: { text: name, safe: true },
      effects: []
    }))
  }
  const read = readAtlasPackage(JSON.stringify(file))
  if (!read.ok) {
    throw new Error(read.problem)
  }
  return read.atlas
}

export const PRETEND_ATLAS: AtlasByLanguage = {
  en: withOptions(enText),
  pt: withOptions(ptText)
}

/** Its point goes ahead, so that the eight options come in the middle of the way. */
const AHEAD = [35292, ESSENCES]
const AFTER = 23

/** The recommended order, saying which option to take in each choice and why. */
export function pretendPlan(): AtlasPlan {
  const plan = recommendedPlan(PRETEND_ATLAS.en, 'pt')
  if (!plan) {
    throw new Error('There is no recommended order')
  }
  const steps = plan.parts.flatMap((part) => part.steps)
  const ahead = steps.filter(({ point }) => AHEAD.includes(point))
  const others = steps.filter(({ point }) => !AHEAD.includes(point))
  const choices = Object.values(PRETEND_ATLAS.en.trees[0]!.nodes).filter(
    ({ options }) => options.length > 0
  )
  return {
    ...plan,
    parts: [
      {
        steps: [...others.slice(0, AFTER), ...ahead, ...others.slice(AFTER)].map((step) => {
          const place = choices.findIndex(({ id }) => id === step.point)
          if (place === -1) {
            return step
          }
          const { choose, why } = choiceOf(step.point, place)
          return { ...step, option: `opcao-${choose}`, reason: { text: why, safe: true } }
        })
      }
    ]
  }
}
