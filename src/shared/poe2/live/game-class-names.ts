import { ASCENDANCIES_BY_CLASS, classNameId, isClassNameId, type ClassNameId } from '../class-names'

/** How the game writes them in Portuguese, version 1.0. */
const IN_PORTUGUESE: Readonly<Record<string, ClassNameId>> = {
  guerreiro: 'warrior',
  titã: 'titan',
  'arauto da guerra': 'warbringer',
  'ferreiro de kitava': 'smith-of-kitava',
  bruxa: 'witch',
  'maga sangrenta': 'blood-mage',
  infernalista: 'infernalist',
  'lich abissal': 'abyssal-lich',
  feiticeira: 'sorceress',
  tempesta: 'stormweaver',
  cronomante: 'chronomancer',
  'discípula de varashta': 'disciple-of-varashta',
  patrulheira: 'ranger',
  atiradora: 'deadeye',
  desbravadora: 'pathfinder',
  caçadora: 'huntress',
  amazona: 'amazon',
  ritualista: 'ritualist',
  'andarilha espiritual': 'spirit-walker',
  monge: 'monk',
  invocador: 'invoker',
  'acólito de chayula': 'acolyte-of-chayula',
  'artista marcial': 'martial-artist',
  mercenário: 'mercenary',
  'caçador de bruxas': 'witchhunter',
  'legionário gemante': 'gemling-legionnaire',
  estrategista: 'tactician',
  druida: 'druid',
  oráculo: 'oracle',
  xamã: 'shaman',
  duelista: 'duelist',
  cavaleiro: 'knight',
  'mestre de armas': 'master-at-arms',
  sombra: 'shadow',
  assassino: 'assassin',
  infiltrador: 'infiltrator'
}

/** A class or ascendancy as the game writes it in either of the app's languages. */
export function gameClassId(name: string): ClassNameId | null {
  return classNameId(name) ?? IN_PORTUGUESE[name.trim().toLowerCase()] ?? null
}

/** The class an ascendancy belongs to; a class is its own. */
export function baseClassOf(id: ClassNameId): ClassNameId {
  const own = Object.entries(ASCENDANCIES_BY_CLASS).find(([, all]) =>
    (all as readonly string[]).includes(id)
  )?.[0]
  return isClassNameId(own) ? own : id
}
