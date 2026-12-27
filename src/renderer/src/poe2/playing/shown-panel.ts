import { useMemo } from 'react'
import { ITEM_SLOTS, type ItemSlot } from '../../../../shared/poe2/highlight-targets'
import type {
  PlayingNumber,
  PlayingNumberId,
  PlayingPiece,
  PlayingUnsaid,
  PlayingView
} from '../../../../shared/poe2/windows/playing'
import type { TipView } from '../../../../shared/poe2/windows/tip-view'
import type { OwnNumbers } from '../../../../shared/poe2/live'
import { shownDamageOf, shownNumbers } from '../build/calculated'
import { moreNumbers } from '../build/more-numbers'
import { usePlannerPlan } from '../build/author-notes'
import type { ShownCharacter } from '../build/shown-character'
import { useShownItems, type ShownItem } from '../build/shown-pieces'
import type { CheckNotice, CheckTarget } from '../check-up/check-notice'
import { useTipWriter } from '../game-tip/use-tip-view'
import type { Poe2Texts } from '../i18n/texts'
import { useText } from '../i18n/use-text'
import { ownNumbersNote } from '../live/live-words'

export function numbersOf(
  character: Pick<ShownCharacter, 'stats' | 'more' | 'damageOf'>,
  notices: readonly CheckNotice[] | null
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
    // Said only when there is one: the app does not always know how the person hits.
    ...(stats.damage
      ? [{ ...number('damage', stats.damage), ...(damageOf !== 'player' && { whose: damageOf }) }]
      : [])
  ]
}

/** The person's own, as the game tells them; nothing is known of them before they are measured. What
 *  the check-up says is of the build, so none is called short here. */
export function ownNumbersOf(
  measured: Extract<OwnNumbers, { status: 'calculated' }> | null
): readonly PlayingNumber[] {
  const stats = measured ? shownNumbers(measured.stats) : {}
  const more = measured && moreNumbers(measured.stats)
  const all = numbersOf(
    { stats, more, damageOf: measured ? shownDamageOf(measured.stats) : 'player' },
    null
  )
  // What the app cannot know is said once, under them.
  return measured
    ? all
        .filter(({ value }) => value !== null)
        .map((one) => (one.id === 'spirit' ? { ...one, short: one.value! > (one.of ?? 0) } : one))
    : all
}

/** The numbers with whose they are, and what is missing to have the person's: never the build's, at
 *  another level, while the game tells of the person. */
export function numbersPart(
  { t }: Poe2Texts,
  own: { readonly numbers: OwnNumbers | null; readonly isMeasuring: boolean } | null,
  character: ShownCharacter,
  notices: readonly CheckNotice[] | null,
  unsaid: PlayingUnsaid | null,
  /** What does not fit of the Spirit is said under the numbers. */
  saysSpirit = false
): Pick<PlayingView, 'numbers' | 'numbersNote' | 'numbersAre' | 'calculating' | 'spirit'> {
  if (!own || (!own.isMeasuring && !own.numbers)) {
    const fit = notices?.find(({ key }) => key === 'spirit')
    return {
      ...(fit && { spirit: { text: `${fit.title}. ${fit.why}`, sure: fit.basis !== 'unsure' } }),
      numbers: numbersOf(character, notices),
      numbersNote: character.example ? null : t('playNumbersTarget'),
      numbersAre: 'target',
      calculating: character.calculating
    }
  }
  const { numbers, isMeasuring: calculating } = own
  if (!numbers || numbers.status === 'calculated') {
    return {
      numbers: ownNumbersOf(numbers),
      numbersNote: numbers && ownNumbersNote({ t }, numbers, saysSpirit),
      numbersAre: 'mine',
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

/** One thing to do with a piece at a time: an empty place first, then a piece worth another. */
export function usePieces(notices: readonly CheckNotice[] | null): {
  pieces: readonly PlayingPiece[]
  first: ItemSlot | null
} {
  const { t } = useText()
  const write = useTipWriter()
  const itemIn = useShownItems({ withOwn: true })
  const isPlanner = usePlannerPlan() !== null
  return useMemo(() => {
    const about = (slot: ItemSlot): CheckNotice | undefined =>
      notices?.find(({ targets, key }) => key !== 'freeze' && targets.includes(`item:${slot}`))
    // The game's own hint, and under it what the check-up says of the piece.
    const tipOf = (item: ShownItem, notice: CheckNotice | undefined): TipView => {
      const own = write(
        item.tip ?? { kind: 'words', title: item.slotName, lines: [item.locked ?? t('emptySlot')] }
      )
      return notice
        ? {
            ...own,
            sections: [...own.sections, [{ kind: 'text', text: notice.title, look: 'warning' }]]
          }
        : own
    }
    const pieces = ITEM_SLOTS.map((slot): PlayingPiece => {
      const item = itemIn(slot)
      // Of a build with no pieces, every place would be called empty.
      const notice = isPlanner ? undefined : about(slot)
      const isCharm = slot.startsWith('charm')
      // A unique pair of slow boots may be worn for what else it does; runes only want filling.
      const swaps = notice?.key === 'slots' || (notice?.key === 'boots' && item.rarity !== 'unique')
      const isEmpty = item.name === null
      return {
        slot,
        place: item.slotName,
        name: item.shortName,
        kind: item.kind,
        rarity: item.rarity,
        image: item.image,
        picture: item.picture ?? null,
        mark:
          !notices || isPlanner || (isEmpty && !notice)
            ? null
            : !notice
              ? 'good'
              : swaps && !isCharm
                ? 'swap'
                : 'ok',
        why: notice?.title ?? null,
        tip: tipOf(item, notice)
      }
    })
    const swaps = pieces.filter(({ mark }) => mark === 'swap')
    return { pieces, first: (swaps.find(({ name }) => !name) ?? swaps[0])?.slot ?? null }
  }, [itemIn, notices, isPlanner, t, write])
}
