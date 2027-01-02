import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ChevronUp } from 'lucide-react'
import { NewVersionNotice } from '../app-version/NewVersionNotice'
import { CampaignQuestion } from '../atlas/CampaignQuestion'
import { NOTICE_WAITS_MS } from '../browser/PageNotices'
import { FollowPanel } from '../build/FollowPanel'
import { UnrecognisedNotice } from '../build/Unrecognised'
import { useOnline } from '../chat/use-account'
import { CopiedItemPanel } from '../copied-item/CopiedItemPanel'
import { CopiedLine } from '../copied-item/CopiedLine'
import { HiddenByGame } from '../copied-item/HiddenByGame'
import { useCopiedItem } from '../copied-item/copied-item-store'
import { useItemHere } from '../copied-item/use-item-here'
import { useWholeBeside } from '../copied-item/whole-beside'
import { useText } from '../i18n/use-text'
import { CharacterChanged } from '../live/CharacterChanged'
import { AiMissedNotice } from '../live/AiMissedNotice'
import { LiveAiNotice } from '../live/LiveAiNotice'
import { LiveQuestion } from '../live/LiveQuestion'
import { LiveStopped } from '../live/LiveStopped'
import { PlayBesideNotice } from '../live/PlayBeside'
import { PiecesQuestion } from '../live/WhosePieces'
import { WeaponSetNotice } from '../live/WeaponSetNotice'
import { EndOfParts, PhaseComing } from '../live/PhaseNotices'
import { SwitchOffer } from '../live/SwitchOffer'
import { WhichBuild } from '../live/WhichBuild'
import { useMoveOnChange } from '../motion/use-motion'
import { ANOTHER, SHORT } from '../motion/use-opens'
import { ClosedByItself } from '../report/ClosedByItself'
import { DataNotOpened } from '../saved-data/DataNotOpened'
import { FilterNews } from '../session-help/FilterNews'
import { noticesSaid, useLastNotices, type NoticeKind } from '../session-help/last-notices'
import { VendorNews } from '../session-help/VendorNews'
import { UnfinishedForget } from '../settings/UnfinishedForget'
import { ToGameNotice } from '../to-game/ToGameNotice'
import { PanelKeyTaken } from '../windows/PanelKeyTaken'
import { NoticeLine } from './NoticeLine'
import { NoticeShown } from './notice-shown'
import { useShellPlace } from './shell-place'
import { StatusNotice } from './StatusNotice'
import { useChatVisible } from './use-chat-visible'
import { useRoomToRead } from './use-room-to-read'

function Offline(): React.JSX.Element | null {
  const { t } = useText()
  return useOnline() ? null : (
    <div className="panel-notice">
      <StatusNotice icon="browser" title={t('offlineTitle')} text={t('offlineText')} />
    </div>
  )
}

/** What the app itself has to say, the most important first. Each one is null with nothing to say. A
 *  new one gets its place here, and nowhere else. Without internet what the app shows is still good,
 *  so that waits for the questions, unless the person is where the internet is needed. The
 *  conversation says it by itself. */
const NOTICES = [
  UnfinishedForget,
  DataNotOpened,
  ClosedByItself,
  FollowPanel,
  LiveQuestion,
  SwitchOffer,
  CharacterChanged,
  WhichBuild,
  PiecesQuestion,
  WeaponSetNotice,
  EndOfParts,
  PhaseComing,
  LiveStopped,
  LiveAiNotice,
  AiMissedNotice,
  PlayBesideNotice,
  PanelKeyTaken,
  UnrecognisedNotice,
  VendorNews,
  FilterNews,
  ToGameNotice,
  CampaignQuestion,
  Offline,
  NewVersionNotice
]
const NOTICES_ON_THE_WEB = [Offline, ...NOTICES.filter((notice) => notice !== Offline)]
/** The number of each one stays when they change places, and says which is on the screen. */
const ALL = [CopiedItemPanel, HiddenByGame, ...NOTICES]

/** Those kept in the last notices. The copied item has a list of its own, and being without internet
 *  is over by the time it is read there. */
const KIND = new Map<() => React.ReactNode, NoticeKind>([
  [UnfinishedForget, 'forget'],
  [DataNotOpened, 'data'],
  [ClosedByItself, 'closed'],
  [FollowPanel, 'follow'],
  [LiveQuestion, 'question'],
  [SwitchOffer, 'switch'],
  [CharacterChanged, 'changed'],
  [WhichBuild, 'which-build'],
  [PiecesQuestion, 'pieces'],
  [LiveStopped, 'live'],
  [LiveAiNotice, 'ai'],
  [AiMissedNotice, 'ai-missed'],
  [PlayBesideNotice, 'beside'],
  [PanelKeyTaken, 'panel-key'],
  [UnrecognisedNotice, 'unrecognised'],
  [VendorNews, 'vendors'],
  [FilterNews, 'filter'],
  [ToGameNotice, 'to-game'],
  [CampaignQuestion, 'campaign'],
  [NewVersionNotice, 'version']
])

const hasButton = (node: Node): boolean =>
  node instanceof Element && (node.matches('button') || node.querySelector('button') !== null)

/** Buttons this soon after a press inside a notice are the next step of what the person pressed. */
const BY_PRESS_MS = 100
/** Then only the second click of a double click is early: the person is waiting for these buttons. */
const NEXT_STEP_WAITS_MS = 300

/** The notice the person went on to, or opened, while the item in front was this one. */
type Chosen = { readonly notice: number; readonly item: string | null }

/** One notice at a time; a button goes on to the next, and closes none. They are with the
 *  conversation, or over the tabs when a narrow window hides it. An item the person just copied comes
 *  before all there; over the tabs it has a place of its own. Above messages (`isTalking`) each one is a line, and opens over them. */
export function AppNotices(props: {
  side: 'chat' | 'tabs'
  isTalking?: boolean
}): React.JSX.Element {
  const { side, isTalking = false } = props
  const { t } = useText()
  const place = useRef<HTMLDivElement>(null)
  const spoken = useRef<HTMLParagraphElement>(null)
  const cameAt = useRef(0)
  const pressedAt = useRef(-Infinity)
  const nextStepAt = useRef(-Infinity)
  const hadFocus = useRef(false)
  const [saying, setSaying] = useState<readonly number[]>([])
  const [chosen, setChosen] = useState<Chosen | null>(null)
  const isHere = useChatVisible() === (side === 'chat')
  const card = useItemHere()
  const item = card?.id ?? null
  const [opened, setOpened] = useState<Chosen | null>(null)
  const line = useRef<HTMLDivElement>(null)
  const onTheWeb = useShellPlace(({ tab }) => tab === 'web')
  // The panel of the item also listens for it, so it is always there.
  const slots = [
    ...(side === 'chat' ? [CopiedItemPanel, HiddenByGame] : []),
    ...(isHere ? (onTheWeb ? NOTICES_ON_THE_WEB : NOTICES) : [])
  ].map((Notice) => ({ Notice, id: ALL.indexOf(Notice) }))

  // Only the page knows which ones have something to say. All of them stay in it, so none is lost.
  useLayoutEffect(() => {
    const slots = place.current
    if (!slots) {
      return
    }
    let before: readonly number[] = []
    const count = (): void => {
      const now = [...slots.children]
        .filter((slot) => slot.matches('[data-notice]') && slot.childElementCount > 0)
        .map((slot) => Number((slot as HTMLElement).dataset.notice))
      // The side without notices has nothing to tell of them.
      if (slots.querySelector(`[data-notice="${ALL.indexOf(FollowPanel)}"]`)) {
        noticesSaid(
          now.flatMap((id) => {
            const kind = KIND.get(ALL[id]!)
            const title = slots.querySelector(`[data-notice="${id}"] h2`)?.textContent
            return kind && title ? [{ kind, title }] : []
          })
        )
      }
      if (now.join() === before.join()) {
        return
      }
      // One that comes before all the others, or passes in front of them, is seen at once.
      if (now[0] !== before[0] && (!before.includes(now[0]) || now.includes(before[0]))) {
        setChosen(null)
      }
      before = now
      setSaying(now)
    }
    count()
    const watch = new MutationObserver((changes) => {
      // The answer of an item brings buttons to a notice already there.
      if (changes.some(({ addedNodes }) => [...addedNodes].some(hasButton))) {
        const now = performance.now()
        const isNextStep = now - pressedAt.current < BY_PRESS_MS
        ;(isNextStep ? nextStepAt : cameAt).current = now
      }
      count()
    })
    watch.observe(slots, { childList: true, subtree: true })
    return () => watch.disconnect()
  }, [])

  // From the last notices the person goes back to one that still waits.
  const asked = useLastNotices((all) => all.asked)
  useEffect(() => {
    const notice = ALL.findIndex((Notice) => KIND.get(Notice) === asked)
    if (asked && isHere) {
      useLastNotices.setState({ asked: null })
      if (saying.includes(notice)) {
        setChosen({ notice, item })
        setOpened({ notice, item })
      }
    }
  }, [asked, isHere, saying, item])

  const itemAsked = useCopiedItem((all) => all.asked)
  useEffect(() => {
    const notice = ALL.indexOf(CopiedItemPanel)
    if (side === 'chat' && itemAsked && itemAsked === item && saying.includes(notice)) {
      useCopiedItem.setState({ asked: null })
      setChosen({ notice, item })
      setOpened({ notice, item })
    }
  }, [side, itemAsked, item, saying])

  const goneOnTo =
    chosen && chosen.item === item && saying.includes(chosen.notice) ? chosen.notice : null
  const shown = goneOnTo ?? saying[0] ?? null
  const more = saying.length - (shown === null ? 0 : 1)
  const copied = shown === ALL.indexOf(CopiedItemPanel) ? card : null
  const wantsOpen = opened !== null && opened.notice === shown && opened.item === item
  const room = useRoomToRead(place, {
    shown: side === 'chat' ? shown : null,
    isItem: copied !== null,
    hasMore: more > 0,
    isTalking,
    isOpen: wantsOpen
  })
  // The whole answer is said once: with it in Playing there is nothing to open here.
  const isBeside = useWholeBeside(copied?.id ?? null)
  const isOpen = room.isFolded && wantsOpen && !isBeside
  const isLine = copied === null || room.isLine || isBeside
  const fold = room.isFolded ? (isOpen ? 'open' : 'closed') : undefined
  useMoveOnChange(line, `${fold} ${isLine}`, ANOTHER, SHORT)
  useMoveOnChange(place, fold, ANOTHER, SHORT)

  // Whoever goes on to anything else, as writing the next question, has the messages back.
  useEffect(() => {
    if (!isOpen) {
      return
    }
    const box = place.current
    box?.querySelector<HTMLElement>(':scope > :not([hidden])')?.focus({ preventScroll: true })
    const leave = ({ target }: Event): void => {
      if (target instanceof Node && !box?.contains(target)) {
        setOpened(null)
      }
    }
    document.addEventListener('pointerdown', leave)
    document.addEventListener('focusin', leave)
    return () => {
      document.removeEventListener('pointerdown', leave)
      document.removeEventListener('focusin', leave)
    }
  }, [isOpen])

  useLayoutEffect(() => {
    cameAt.current = performance.now()
    const slot = place.current?.querySelector<HTMLElement>(`[data-notice="${shown}"]`)
    if (spoken.current) {
      // The item says its own answer.
      spoken.current.textContent =
        shown === ALL.indexOf(CopiedItemPanel) ? '' : (slot?.querySelector('h2')?.textContent ?? '')
    }
    const { activeElement } = document
    const isFocusLost =
      activeElement === document.body || place.current?.contains(activeElement) === true
    if (slot && hadFocus.current && isFocusLost && !slot.contains(activeElement)) {
      slot.focus({ preventScroll: true })
    }
  }, [shown])

  /** What comes to the front may do so under the mouse, as with the second click of a double click.
   *  A press only counts once the person had time to see it. */
  const dropEarlyClick = (event: React.MouseEvent): void => {
    const now = performance.now()
    const wait = event.detail > 1 ? NOTICE_WAITS_MS : NEXT_STEP_WAITS_MS
    if (now - cameAt.current < NOTICE_WAITS_MS || now - nextStepAt.current < wait) {
      event.preventDefault()
      event.stopPropagation()
      return
    }
    pressedAt.current = now
  }
  const goOn = (): void => {
    const next = saying[(shown === null ? -1 : saying.indexOf(shown)) + 1] ?? saying[0]
    setChosen({ notice: next, item })
  }
  const open = (): void => {
    // What opens is under the mouse too.
    nextStepAt.current = performance.now()
    setOpened(shown === null ? null : { notice: shown, item })
  }
  const foldBack = (): void => {
    setOpened(null)
    line.current?.querySelector('button')?.focus({ preventScroll: true })
  }

  return (
    <>
      {room.isFolded ? (
        <div
          ref={line}
          className="folded"
          data-line={isLine}
          inert={isOpen}
          onClickCapture={dropEarlyClick}
        >
          {copied ? (
            <CopiedLine card={copied} isLine={isLine} onOpen={isBeside ? null : open} />
          ) : (
            <NoticeLine
              title={room.title}
              onOpen={open}
              quick={room.quick}
              onQuick={() =>
                place.current
                  ?.querySelector<HTMLElement>(`[data-notice="${shown}"] [data-quick]`)
                  ?.click()
              }
            />
          )}
        </div>
      ) : null}
      <div
        ref={place}
        className="app-notices"
        data-fold={fold}
        style={isOpen ? { maxHeight: room.free } : undefined}
        onClickCapture={dropEarlyClick}
        onKeyDown={(event) => {
          if (isOpen && event.key === 'Escape') {
            event.stopPropagation()
            foldBack()
          }
        }}
        onFocus={() => {
          hadFocus.current = true
        }}
        onBlur={({ currentTarget, relatedTarget }) => {
          // Null when the notice itself went away: the focus goes on to the next one.
          if (relatedTarget && !currentTarget.contains(relatedTarget)) {
            hadFocus.current = false
          }
        }}
      >
        {slots.map(({ Notice, id }) => (
          <div key={id} data-notice={id} hidden={id !== shown} tabIndex={-1}>
            <NoticeShown value={id === shown}>
              <Notice />
            </NoticeShown>
          </div>
        ))}
        {isOpen ? (
          <button type="button" className="fold-notice" onClick={foldBack}>
            {t('noticeLess')}
            <ChevronUp size={16} aria-hidden />
          </button>
        ) : null}
      </div>
      <p ref={spoken} className="notice-spoken" role="status" />
      {more > 0 ? (
        <button type="button" className="more-notices" inert={isOpen} onClick={goOn}>
          <span>{more === 1 ? t('oneMoreNotice') : t('moreNotices', { n: more })}</span>
          <b>{t('nextNotice')}</b>
        </button>
      ) : null}
    </>
  )
}
