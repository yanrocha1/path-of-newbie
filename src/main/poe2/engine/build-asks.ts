import type {
  Poe2Attribute,
  Poe2Attributes,
  Poe2BuildAsks,
  Poe2SpiritSkill
} from '../../../shared/poe2/engine'
import type { EngineReading } from './pob-engine-readings'
import { asList, asRec, numOrNull, type Rec } from './pob-engine-upgrade-values'

const amount = (raw: unknown): number => numOrNull(raw) ?? 0
const attributesOf = ({ str, dex, int }: Rec): Poe2Attributes => ({
  str: amount(str),
  dex: amount(dex),
  int: amount(int)
})
const isAttribute = (raw: unknown): raw is Poe2Attribute =>
  raw === 'str' || raw === 'dex' || raw === 'int'

export const spiritSkills = (raw: unknown): readonly Poe2SpiritSkill[] =>
  asList(raw).map(({ name, from, spirit, gem }) => ({
    name: String(name),
    from: amount(from),
    spirit: amount(spirit),
    isGem: gem === true
  }))

/** What the stage in the engine asks for, and what whoever is there has. */
export const readBuildAsks: EngineReading<Poe2BuildAsks> = async (send) => {
  const root = asRec(await send({ op: 'asks' }))
  const has = asRec(root.has)
  const spirit = asRec(root.spirit)
  const rewards = asRec(root.rewards)
  return {
    plain: root.plain === true,
    gems: asList(root.gems).map(({ name, from, steps }) => ({
      name: String(name),
      from: amount(from),
      steps: asList(steps).map((step) => ({ from: amount(step.from), ...attributesOf(step) }))
    })),
    supports: asList(root.supports).map(({ name, from, color }) => ({
      name: String(name),
      from: amount(from),
      attribute: isAttribute(color) ? color : null
    })),
    pieces: asList(root.pieces).map((piece) => ({
      slot: String(piece.slot),
      from: amount(piece.from),
      ...attributesOf(piece)
    })),
    points: asList(root.points).map((point) => ({ id: amount(point.id), ...attributesOf(point) })),
    has: { ...attributesOf(has), spirit: amount(has.spirit) },
    spiritAsked: amount(spirit.asked),
    spiritOf: spiritSkills(spirit.skills),
    // A file that marks some of them says which ones the person has.
    spiritToCome: rewards.anyTaken === true ? 0 : amount(rewards.spirit)
  }
}
