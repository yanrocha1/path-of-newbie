import { ITEM_SLOTS, type ItemSlot } from '../../../shared/poe2/highlight-targets'
import {
  bonusStep,
  CAMPAIGN,
  LEVELING_ACTS,
  LOOK_FOR,
  type ActGem,
  type ActPiece,
  type ActPoints,
  type ActSkill,
  type BuildAct,
  type LevelingActId,
  type LevelingEdits,
  type LevelingText
} from '../../../shared/poe2/leveling'
import { gemUsableFrom } from '../build/planner-build'
import type { PlannerGameData } from '../build/planner-game-data'
import type { SupportGems } from '../swap/support-gems'
import { orClosest } from './engine-names'
import type { ItemBases } from './item-bases'
import { rangeOf, whyIn } from './leveling-words'
import { fieldsOf, listIn, nameIn, numberIn } from './read-changes'
import { skillGemNamed } from './skill-changes'
import { ToolRefused } from './tool-refused'

export type LevelingNames = {
  readonly game: PlannerGameData
  readonly supports: SupportGems
  readonly bases: ItemBases
}
type Fields = Record<string, unknown>

const MOST_SKILLS = 12
const MOST_SUPPORTS = 5
const MOST_PIECES = 20
const MOST_POINTS = 123
const NOT_YOURS =
  'Rewards, flasks, goals and penalties come from the table of the app and cannot be written. Send only "act", "skills", "pieces" and "points".'

const isSaid = (value: unknown): boolean => value !== undefined && value !== null && value !== ''

function only(fields: Fields, known: readonly string[]): void {
  const other = Object.keys(fields).find((name) => !known.includes(name) && isSaid(fields[name]))
  if (other !== undefined) {
    throw new ToolRefused(NOT_YOURS)
  }
}

function atMost(raw: unknown, most: number, what: string): readonly Fields[] {
  const all = listIn(raw).map(fieldsOf)
  if (all.length > most) {
    throw new ToolRefused(`At most ${most} ${what}.`)
  }
  return all
}

/** One act's words into names the game has and levels it allows. */
class ActReader {
  /** Names of gems and pieces may hold one of the campaign's: they give nothing away. */
  private readonly named: string[] = []
  private readonly from: number
  private readonly last: number

  constructor(
    private readonly act: LevelingActId,
    private readonly names: LevelingNames
  ) {
    ;({ from: this.from, last: this.last } = rangeOf(act))
  }

  read(fields: Fields): Partial<BuildAct> {
    only(fields, ['act', 'skills', 'pieces', 'points'])
    return {
      ...(isSaid(fields.skills) && {
        skills: atMost(fields.skills, MOST_SKILLS, 'skills in an act').map((one) => this.skill(one))
      }),
      ...(isSaid(fields.pieces) && {
        pieces: atMost(fields.pieces, MOST_PIECES, 'pieces in an act').map((one) => this.piece(one))
      }),
      ...(isSaid(fields.points) && {
        points: atMost(fields.points, MOST_PIECES, 'groups of points in an act').map((one, at) =>
          this.points(one, at)
        )
      })
    }
  }

  private level(said: unknown, usable: number, name: string): number {
    if (usable > this.last) {
      throw new ToolRefused(
        `${name} asks for level ${usable}, and act ${this.act} ends about level ${this.last}: put it in a later act.`
      )
    }
    const least = Math.max(usable, this.from)
    return isSaid(said) ? Math.max(least, numberIn(said, 'level', this.from, this.last)) : least
  }

  private why(raw: unknown): LevelingText | null {
    return whyIn(raw, this.named)
  }

  private skill(fields: Fields): ActSkill {
    only(fields, ['gem', 'level', 'instead', 'why', 'supports'])
    const { name, ...gem } = skillGemNamed(this.names, nameIn(fields.gem, 'gem'))
    this.named.push(name)
    const instead = isSaid(fields.instead)
      ? skillGemNamed(this.names, nameIn(fields.instead, 'instead')).name
      : null
    const supports = atMost(fields.supports, MOST_SUPPORTS, 'supports in a skill').map((one) =>
      this.support(one)
    )
    return {
      gem: name,
      level: this.level(fields.level, gemUsableFrom({ name, ...gem }), name),
      instead,
      why: this.why(fields.why),
      supports
    }
  }

  private supportNamed(written: string) {
    const found = this.names.supports.get(written.toLowerCase())
    if (!found) {
      throw new ToolRefused(
        `There is no support gem "${written}".${orClosest(
          written,
          [...this.names.supports.values()].map(({ name }) => name)
        )}`
      )
    }
    this.named.push(found.name)
    return found
  }

  private support(fields: Fields): ActGem {
    only(fields, ['gem', 'level', 'instead', 'why'])
    const { name } = this.supportNamed(nameIn(fields.gem, 'gem'))
    const gem = [...this.names.game.gems.values()].find((known) => known.name === name)
    return {
      gem: name,
      level: this.level(fields.level, gem ? gemUsableFrom(gem) : 1, name),
      instead: isSaid(fields.instead)
        ? this.supportNamed(nameIn(fields.instead, 'instead')).name
        : null,
      why: this.why(fields.why)
    }
  }

  private piece(fields: Fields): ActPiece {
    only(fields, ['slot', 'unique', 'base', 'look_for', 'level', 'why'])
    const slot = ITEM_SLOTS.find((known) => known === fields.slot) as ItemSlot | undefined
    if (!slot) {
      throw new ToolRefused(`"slot" must be one of: ${ITEM_SLOTS.join(', ')}.`)
    }
    const { game, bases } = this.names
    const written = nameIn(fields.unique, 'unique')
    const uniques = [...game.uniques.values()]
    const unique = uniques.find(({ name }) => name.toLowerCase() === written.toLowerCase())
    if (written && !unique) {
      throw new ToolRefused(
        `There is no unique "${written}".${orClosest(
          written,
          uniques.map(({ name }) => name)
        )}`
      )
    }
    const wanted = unique?.base ?? nameIn(fields.base, 'base')
    const base = [...bases.values()].find(({ name }) => name.toLowerCase() === wanted.toLowerCase())
    if (wanted && !base && !unique) {
      throw new ToolRefused(`There is no item base "${wanted}".${orClosest(wanted, bases.keys())}`)
    }
    const lookFor = listIn(fields.look_for).map((one) => {
      const found = LOOK_FOR.find(({ en }) => en.toLowerCase() === String(one).toLowerCase())
      if (!found) {
        throw new ToolRefused(`"look_for" takes only: ${LOOK_FOR.map(({ en }) => en).join(', ')}.`)
      }
      return found
    })
    if (!unique && !base && lookFor.length === 0) {
      throw new ToolRefused('Each piece needs "unique", "base" or "look_for".')
    }
    const name = unique?.name ?? base?.name ?? slot
    this.named.push(name, ...(base ? [base.name] : []))
    return {
      slot,
      unique: unique?.name ?? null,
      base: base?.name ?? null,
      lookFor: lookFor.slice(0, 4),
      level: this.level(fields.level, Math.max(unique?.level ?? 0, base?.level ?? 0, 1), name),
      why: this.why(fields.why)
    }
  }

  private points(fields: Fields, at: number): ActPoints {
    only(fields, ['take', 'back', 'level', 'why'])
    const count = (field: 'take' | 'back'): number =>
      isSaid(fields[field]) ? numberIn(fields[field], field, 0, MOST_POINTS) : 0
    const [take, back] = [count('take'), count('back')]
    if (take + back === 0) {
      throw new ToolRefused('"points" needs "take", "back" or both.')
    }
    return {
      key: `ai-${this.act}-${at + 1}`,
      take,
      back,
      level: this.level(fields.level, 1, 'It'),
      why: this.why(fields.why)
    }
  }
}

function choicesIn(raw: unknown): LevelingEdits['choices'] {
  const open = CAMPAIGN.rewards.filter(({ options }) => options.length > 0)
  return Object.fromEntries(
    atMost(raw, open.length, 'choices').map((fields) => {
      only(fields, ['bonus', 'option', 'why'])
      const said = nameIn(fields.bonus, 'bonus')
      const bonus = open.find(({ id }) => id === said || bonusStep(id) === said)
      if (!bonus) {
        throw new ToolRefused(`"bonus" must be one of: ${open.map(({ id }) => id).join(', ')}.`)
      }
      const option = bonus.options.find(({ id }) => id === fields.option)
      if (!option) {
        throw new ToolRefused(
          `"option" of ${bonus.id} must be one of: ${bonus.options.map(({ id }) => id).join(', ')}.`
        )
      }
      return [bonusStep(bonus.id), { option: option.id, why: whyIn(fields.why, []) }]
    })
  )
}

/** All or nothing: one wrong name and none of it is written. */
export function levelingChangesIn(
  args: Fields,
  names: LevelingNames
): Pick<LevelingEdits, 'acts' | 'choices'> {
  only(args, ['acts', 'choices', 'from_guide'])
  const acts = atMost(args.acts, LEVELING_ACTS.length, 'acts in one call').map((fields) => {
    const act = numberIn(fields.act, 'act', 1, LEVELING_ACTS.length) as LevelingActId
    return [act, new ActReader(act, names).read(fields)] as const
  })
  if (new Set(acts.map(([act]) => act)).size < acts.length) {
    throw new ToolRefused('Send each act once.')
  }
  return { acts: Object.fromEntries(acts), choices: choicesIn(args.choices) }
}
