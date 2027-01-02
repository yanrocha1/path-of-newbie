import { useEffect, useRef } from 'react'
import {
  END_RESISTANCE_PENALTY,
  isUncounted,
  uncountedRewards,
  type RewardsLeft
} from '../../../../shared/poe2/build/campaign-rewards'
import type { Poe2PieceWish } from '../../../../shared/poe2/engine'
import type { ItemSlot } from '../../../../shared/poe2/highlight-targets'
import { useBuild } from '../build/current-build'
import { useCampaignNow } from '../check-up/use-check-notices'
import { useCheckUp } from '../check-up/use-check-up'
import { Drawing } from '../copied-item/CopiedDrawing'
import { useGameWords } from '../game-tip/use-game-words'
import { useTipPiece } from '../game-tip/use-tip-anchor'
import { useText, type TextKey } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { Ember } from '../shell/Ember'
import { Icon } from '../shell/Icon'
import { Button } from '../system/Button'
import { usePieceWishes, type WishesRead } from './use-piece-wishes'
import { wishWords } from './wish-words'

const SAID = {
  good: 'wishGood',
  costs: 'wishCosts',
  unique: 'wishUnique',
  'not-measured': 'wishNotMeasured',
  'no-level': 'wishNoLevel',
  unknown: 'wishUnknown'
} as const satisfies Record<string, TextKey>

/** The mod as the game writes it and its gain; how it was measured is in the hint. */
function Wish({
  wish,
  isOwn,
  left
}: {
  wish: Poe2PieceWish
  isOwn: boolean
  left: RewardsLeft | null
}): React.JSX.Element {
  const texts = useText()
  const { t, n } = texts
  const words = useGameWords()
  const language = usePoe2Preferences((state) => state.language)
  const build = useBuild((state) => state.build)
  const selection = useBuild((state) => state.selection)
  const checkUp = useCheckUp()
  const inCampaign = useCampaignNow(checkUp) !== 'over'
  const { gain, instead, better } = wish
  const uncounted = left ? { left } : !build || !selection || uncountedRewards(build, selection)
  const list = (names: readonly string[]): string => new Intl.ListFormat(language).format(names)
  const { icon, text } = wishWords(gain, texts, list, uncounted, isOwn, words)
  const title = words.lines(wish.lines).join(' · ')
  const [worn] = instead === null ? [] : words.lines([instead])
  const lack =
    gain.is === 'mend'
      ? gain.what
      : gain.is === 'number' && gain.short !== null
        ? gain.what[0]
        : null
  const isResistance = gain.is === 'number' && lack !== null
  const penalty = checkUp?.facts.resistancePenalty
  const lines = [
    ...(worn
      ? [t(better ? (isOwn ? 'wishBetter' : 'wishBetterInBuild') : 'wishInstead', { line: worn })]
      : []),
    ...(gain.is === 'share' && gain.what === 'effectiveLife' ? [t('swapEffectiveLife')] : []),
    t('wishAbout'),
    ...(isResistance && inCampaign && penalty === END_RESISTANCE_PENALTY
      ? [t('wishEndPenalty', { n: n(penalty) })]
      : []),
    ...(lack !== null && isUncounted(uncounted, lack as Parameters<typeof isUncounted>[1])
      ? [t(left ? 'rewardsNotKnown' : 'checkUncounted')]
      : [])
  ]
  const tip = useTipPiece({ kind: 'words', title, type: text, lines })
  return (
    <li>
      <div className="wish" {...tip}>
        <Icon name={icon} size={24} />
        <b>{title}</b>
        <span>{text}</span>
      </div>
    </li>
  )
}

function Read({ read }: { read: WishesRead }): React.JSX.Element {
  const { t } = useText()
  if (read === 'calculating') {
    return (
      <p className="wish-said">
        <Ember moving size={16} />
        {t('wishCalculating')}
      </p>
    )
  }
  const status = typeof read === 'string' ? read : read.status
  const own = typeof read === 'string' ? undefined : read.own
  return (
    <>
      {own ? (
        <div className="wish-own">
          <Drawing head={own.head} />
          <b>{own.head.name ?? own.head.base ?? t('copiedUnnamed')}</b>
          <span>{t(own.lent ? 'wishOfYoursLent' : 'wishOfYours')}</span>
        </div>
      ) : own === null ? (
        <p className="wish-of">{t('wishOfBuild')}</p>
      ) : null}
      {typeof read !== 'string' && read.status === 'wishes' ? (
        <ol>
          {read.wishes.map((wish) => (
            <Wish
              key={wish.lines.join()}
              wish={wish}
              isOwn={own !== null}
              left={own?.rewardsLeft ?? null}
            />
          ))}
        </ol>
      ) : (
        <p className="wish-said">
          {status === 'good' ? <Icon name="accept" size={16} /> : null}
          {t(SAID[status as keyof typeof SAID])}
        </p>
      )}
    </>
  )
}

/** What to look for in the piece in focus: numbers of the engine, never of the AI. Until the person
 *  opens the piece it is only a button, and nothing is calculated. */
export function PieceWishes(props: {
  slot: ItemSlot
  opened: boolean
  onOpen: () => void
}): React.JSX.Element {
  const { t } = useText()
  const { slot, opened } = props
  const read = usePieceWishes(slot, opened)
  const frame = useRef<HTMLDivElement>(null)
  const isRead = read !== 'calculating'
  useEffect(() => {
    if (opened) {
      frame.current?.scrollIntoView({ block: 'nearest' })
    }
  }, [slot, opened, isRead])
  return (
    <div ref={frame} className="wishes" aria-busy={opened && !isRead}>
      {opened ? (
        <>
          <h4>{t('wishTitle')}</h4>
          <Read read={read} />
          <Button onClick={props.onOpen}>{t('buildSeeLines')}</Button>
        </>
      ) : (
        <Button kind="main" onClick={props.onOpen}>
          {t('wishTitle')}
        </Button>
      )}
    </div>
  )
}
