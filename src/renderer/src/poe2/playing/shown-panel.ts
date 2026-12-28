import type {
  PlayingNumber,
  PlayingNumberId,
  PlayingUnsaid,
  PlayingView
} from '../../../../shared/poe2/windows/playing'
import type { GameWords } from '../../../../shared/poe2/game-language'
import type { OwnNumbers, WeaponSet } from '../../../../shared/poe2/live'
import { shownDamageOf, shownDamageSkill, shownNumbers } from '../build/calculated'
import { sayDamageSkill } from '../build/damage-skill'
import { moreNumbers } from '../build/more-numbers'
import type { ShownCharacter } from '../build/shown-character'
import { weaponsInstead } from '../build/weapons-counted'
import type { CheckNotice, CheckTarget } from '../check-up/check-notice'
import type { Poe2Texts } from '../i18n/texts'
import { ownNumbersNote, unknownNote } from '../live/live-words'
import type { OwnMeasuring } from '../live/own-numbers-store'

export function numbersOf(
  character: Pick<ShownCharacter, 'stats' | 'more' | 'damageOf'>,
  notices: readonly CheckNotice[] | null,
  /** Of what the damage is, in words. */
  skill: string | null
): readonly PlayingNumber[] {
  const { stats, more, damageOf } = character
  const isShort = (target: CheckTarget): boolean =>
    notices?.some(({ targets }) => targets.includes(target)) ?? false
  const number = (
    id: PlayingNumberId,
    value: number | null | undefined,
    of: number | null = null
  ): PlayingNumber => ({
    id,
    value: value ?? null,
    of,
    short: value != null && isShort(id === 'mana' || id === 'spirit' ? id : `stat:${id}`)
  })
  const all = more?.spirit?.all ?? null
  const asked = more?.spirit && more.spirit.all - more.spirit.free
  const spirit = number('spirit', asked, all)
  return [
    number('life', stats.life),
    number('shield', stats.shield),
    number('mana', more?.mana),
    spirit,
    ...(['fire', 'cold', 'lightning', 'chaos'] as const).map((id) =>
      number(id, stats[id], more?.limits[id].max ?? null)
    ),
    // The app does not always know how the person hits, and says so once it knows the rest.
    ...(stats.damage !== undefined || stats.life !== undefined
      ? [
          {
            ...number('damage', stats.damage),
            ...(damageOf !== 'player' && { whose: damageOf }),
            ...(skill && { skill })
          }
        ]
      : [])
  ]
}

/** The person's own, as the game tells them; nothing is known of them before they are measured. What
 *  the check-up says is of the build, so none is called short here. */
export function ownNumbersOf(
  measured: Extract<OwnNumbers, { status: 'calculated' }> | null,
  skill: string | null
): readonly PlayingNumber[] {
  const stats = measured ? shownNumbers(measured.stats) : {}
  const more = measured && moreNumbers(measured.stats)
  const all = numbersOf(
    { stats, more, damageOf: measured ? shownDamageOf(measured.stats) : 'player' },
    null,
    skill
  )
  // What the app cannot know is said once, under them.
  return measured
    ? all
        .filter(({ id, value }) => value !== null || id === 'damage')
        .map((one) => (one.id === 'spirit' ? { ...one, short: one.value! > (one.of ?? 0) } : one))
    : all
}

/** The numbers with whose they are, and what is missing to have the person's: never the build's, at
 *  another level, while the game tells of the person. */
export function numbersPart(
  { t }: Poe2Texts,
  words: Pick<GameWords, 'name'>,
  own: OwnMeasuring | null,
  character: ShownCharacter,
  notices: readonly CheckNotice[] | null,
  unsaid: PlayingUnsaid | null,
  /** What does not fit of the Spirit is said under the numbers. */
  saysSpirit = false,
  weaponSet?: WeaponSet
): Pick<
  PlayingView,
  'numbers' | 'numbersNote' | 'isCounted' | 'numbersAre' | 'numbersSet' | 'calculating' | 'spirit'
> {
  if (!own || (!own.isMeasuring && !own.numbers)) {
    const fit = notices?.find(({ key }) => key === 'spirit')
    return {
      ...(fit && { spirit: { text: `${fit.title}. ${fit.why}`, sure: fit.basis !== 'unsure' } }),
      numbers: numbersOf(character, notices, sayDamageSkill(character.damageSkill, { t }, words)),
      numbersNote: character.example ? null : t('playNumbersTarget'),
      numbersAre: 'target',
      ...(character.weaponsInstead && { numbersSet: character.weaponsInstead }),
      calculating: character.calculating
    }
  }
  const { numbers, isMeasuring: calculating, last = null } = own
  const isKnown = numbers?.status === 'calculated'
  if (!numbers || isKnown || last) {
    const shown = isKnown ? numbers : last
    const instead = weaponsInstead(shown?.stats, weaponSet)
    return {
      numbers: ownNumbersOf(
        shown,
        sayDamageSkill(shown ? shownDamageSkill(shown.stats) : undefined, { t }, words)
      ),
      numbersNote:
        shown &&
        (isKnown
          ? ownNumbersNote({ t }, shown, saysSpirit)
          : calculating
            ? unknownNote({ t }, shown.progress, saysSpirit)
            : t('numbersNotUpdated')),
      isCounted: isKnown && numbers.progress !== 'unknown',
      numbersAre: 'mine',
      ...(instead && { numbersSet: instead }),
      calculating
    }
  }
  const lacksPieces = numbers.reason === 'no-pieces'
  // How to bring the pieces is said right above, when the file is what leaves them out.
  const how = unsaid?.pieces ? 'playNumbersLater' : 'liveNeedsPieces'
  return {
    numbers: [],
    numbersNote: t(lacksPieces ? how : 'liveNotMeasured'),
    numbersAre: lacksPieces ? 'no-pieces' : 'mine',
    calculating
  }
}
