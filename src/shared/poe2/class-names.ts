/** The game's classes with their ascendancies; the ids are the drawings' file names. */
export const ASCENDANCIES_BY_CLASS = {
  warrior: ['titan', 'warbringer', 'smith-of-kitava'],
  witch: ['blood-mage', 'infernalist', 'lich', 'abyssal-lich'],
  sorceress: ['stormweaver', 'chronomancer', 'disciple-of-varashta'],
  ranger: ['deadeye', 'pathfinder'],
  huntress: ['amazon', 'ritualist', 'spirit-walker'],
  monk: ['invoker', 'acolyte-of-chayula', 'martial-artist'],
  mercenary: ['witchhunter', 'gemling-legionnaire', 'tactician'],
  druid: ['oracle', 'shaman'],
  duelist: ['knight', 'master-at-arms'],
  shadow: ['assassin', 'infiltrator']
} as const

type ClassId = keyof typeof ASCENDANCIES_BY_CLASS
export type ClassNameId = ClassId | (typeof ASCENDANCIES_BY_CLASS)[ClassId][number]

const IDS: ReadonlySet<string> = new Set(
  Object.entries(ASCENDANCIES_BY_CLASS).flatMap(([id, ascendancies]) => [id, ...ascendancies])
)

export function isClassNameId(value: unknown): value is ClassNameId {
  return typeof value === 'string' && IDS.has(value)
}

/** A class or ascendancy as the game writes it, or null when the game has none by that name. */
export function classNameId(name: string | null | undefined): ClassNameId | null {
  const id = (name ?? '').trim().toLowerCase().replace(/\s+/g, '-')
  return isClassNameId(id) ? id : null
}
