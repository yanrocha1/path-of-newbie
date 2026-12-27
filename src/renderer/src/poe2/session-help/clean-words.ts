import type { FilterStep, Keepable } from '../../../../shared/poe2/session-help'
import type { Poe2Texts } from '../i18n/texts'

const NAMES = [
  'cleanStep0',
  'cleanStep1',
  'cleanStep2',
  'cleanStep3',
  'cleanStep4',
  'cleanStep5'
] as const satisfies Record<FilterStep, string>
const GOES = [
  'cleanGoes0',
  'cleanGoes1',
  'cleanGoes2',
  'cleanGoes3',
  'cleanGoes4',
  'cleanGoes5'
] as const satisfies Record<FilterStep, string>

export const stepName = ({ t }: Poe2Texts, step: FilterStep): string => t(NAMES[step])
/** All that is hidden at this step, in one line. */
export const whatGoes = ({ t }: Poe2Texts, step: FilterStep): string =>
  t('cleanGoes', { what: t(GOES[step]) })

/** The game's own words, from its Portuguese files. */
const IN_PORTUGUESE: Readonly<Record<Keepable, string>> = {
  Amulets: 'Amuletos',
  Belts: 'Cintos',
  'Body Armours': 'Peitorais',
  Boots: 'Botas',
  Bows: 'Arcos',
  Bucklers: 'Broquéis',
  Charms: 'Patuás',
  'Crest Shields': 'Escudos-brasão',
  Crossbows: 'Bestas',
  Daggers: 'Adagas',
  Foci: 'Focos',
  Gloves: 'Luvas',
  Helmets: 'Elmos',
  'Life Flasks': 'Frascos de Vida',
  'Mana Flasks': 'Frascos de Mana',
  'One Hand Maces': 'Maças de Uma Mão',
  'One Hand Swords': 'Espadas de Uma Mão',
  Quarterstaves: 'Bastões',
  Quivers: 'Aljavas',
  Rings: 'Anéis',
  Sceptres: 'Cetros',
  Spears: 'Lanças',
  'Stackable Currency': 'Moedas',
  Staves: 'Cajados',
  Talismans: 'Talismãs',
  Targes: 'Tarjas',
  'Tower Shields': 'Escudos Torreões',
  Traps: 'Armadilhas',
  'Two Hand Maces': 'Maças de Duas Mãos',
  'Two Hand Swords': 'Espadas de Duas Mãos',
  Wands: 'Varinhas'
}
export const kindName = ({ l }: Poe2Texts, kind: Keepable): string =>
  l({ pt: IN_PORTUGUESE[kind], en: kind })
export const kindList = (texts: Poe2Texts, kinds: readonly Keepable[]): string =>
  new Intl.ListFormat(texts.l({ pt: 'pt-BR', en: 'en-US' })).format(
    kinds.map((kind) => kindName(texts, kind))
  )
