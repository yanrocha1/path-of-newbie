import { useEffect, useRef } from 'react'
import type { PlayingJewels } from '../../../../shared/poe2/windows/playing-jewels'
import type { PlayingAct } from '../../../../shared/poe2/windows/playing-acts'
import type { Poe2Texts } from '../i18n/texts'
import { Ember } from '../shell/Ember'
import { Icon } from '../shell/Icon'
import { inSight, type Part } from './in-sight'
import type { Camera, Size } from './tree-camera'
import type { TreePoint } from './tree-scene'

type SocketParts = {
  readonly jewels: PlayingJewels
  readonly act: (act: PlayingAct) => void
  readonly texts: Pick<Poe2Texts, 't'>
}

const GAP = 12
const between = (value: number, least: number, most: number): number =>
  Math.max(least, Math.min(value, most))

/** Under the socket, or over it near the end of the map, and always whole. */
export function putBeside(
  box: HTMLElement | null,
  point: TreePoint | undefined,
  now: Camera | null,
  size: Size | null,
  free: Part | null = null
): void {
  if (!box || !point || !now || !size) {
    return
  }
  const { left, right, top, bottom } = inSight(box.parentElement, size, free)
  const x = (point.x - now.x) * now.scale + size.width / 2
  const y = (point.y - now.y) * now.scale + size.height / 2
  const reach = Math.max(point.radius * now.scale, 8) + GAP
  const { offsetWidth, offsetHeight } = box
  const isUnder = y + reach + offsetHeight <= bottom - GAP
  const atX = between(x - offsetWidth / 2, left + GAP, right - offsetWidth - GAP)
  const atY = between(
    isUnder ? y + reach : y - reach - offsetHeight,
    top + GAP,
    bottom - offsetHeight - GAP
  )
  box.style.transform = `translate(${Math.round(atX)}px, ${Math.round(atY)}px)`
}

/** A socket of the person's: the jewel in it, or the wait for one. */
export function SocketBox(
  props: SocketParts & {
    keep: (box: HTMLElement | null) => void
    /** Without it the point cannot be let go here. */
    onUnmark?: (socket: number) => void
  }
): React.JSX.Element | null {
  const { jewels, act, texts, onUnmark } = props
  const { t } = texts
  const { open, off } = jewels
  const box = useRef<HTMLDivElement>(null)
  const socket = open?.socket
  useEffect(() => {
    if (socket !== undefined) {
      box.current?.focus({ preventScroll: true })
    }
  }, [socket])
  if (!open) {
    return null
  }
  const { waits, recent } = open
  const jewel = jewels.mine.find((one) => one.socket === open.socket)
  const press = (name: Extract<PlayingAct, { id: number }>['name']) => () =>
    act({ name, id: open.socket })
  return (
    <div
      ref={(element) => {
        box.current = element
        props.keep(element)
      }}
      className="socket-box"
      role="group"
      aria-label={jewel?.name ?? t('socketEmpty')}
      tabIndex={-1}
    >
      <header>
        <b>{jewel?.name ?? t('socketEmpty')}</b>
        <button
          type="button"
          className="socket-close"
          aria-label={t('close')}
          title={t('close')}
          onClick={() => act({ name: 'playing-socket-close' })}
        >
          <Icon name="close" size={16} />
        </button>
      </header>
      {waits && off ? (
        <>
          <p>{t('playCopyOff')}</p>
          <button
            type="button"
            className="secondary"
            onClick={() => act({ name: 'playing-open', place: 'copied-setting' })}
          >
            {t('liveTurnOn')}
          </button>
        </>
      ) : waits ? (
        <p className="socket-waits" role="status">
          <Ember moving size={20} />
          {t('socketCopy')}
        </p>
      ) : null}
      {waits && recent ? (
        <button type="button" className="secondary" onClick={press('playing-socket-recent')}>
          {t('socketUse', { name: recent })}
        </button>
      ) : null}
      {jewel && !waits ? (
        <div className="socket-ways">
          <button type="button" className="secondary" onClick={press('playing-socket-swap')}>
            {t('socketSwap')}
          </button>
          <button type="button" className="secondary" onClick={press('playing-socket-empty')}>
            {t('socketTake')}
          </button>
        </div>
      ) : null}
      {onUnmark ? (
        <button type="button" className="socket-unmark" onClick={() => onUnmark(open.socket)}>
          {t('socketUnmark')}
        </button>
      ) : null}
    </div>
  )
}

const NEWS = {
  placed: 'jewelPlaced',
  out: 'jewelOut',
  unidentified: 'jewelUnidentified',
  elsewhere: 'jewelElsewhere',
  who: 'jewelWho',
  'no-socket': 'jewelNoSocket',
  taken: 'jewelTaken',
  failed: 'jewelFailed'
} as const

const CHOOSE = {
  'which-socket': 'jewelChoose',
  'full-sockets': 'jewelChooseFull',
  limit: 'jewelChooseLimit',
  'same-name': 'jewelChooseSame'
} as const

export const sayChoosing = (
  { choosing, asks }: Pick<PlayingJewels, 'choosing' | 'asks'>,
  { t }: Pick<Poe2Texts, 't'>
): string => t(CHOOSE[asks?.why ?? 'which-socket'], { name: choosing ?? '' })

export const sayJewelNews = (
  { is, name }: NonNullable<PlayingJewels['news']>,
  { t }: Pick<Poe2Texts, 't'>
): string => t(is === 'taken' && !name ? 'jewelTakenHere' : NEWS[is], { name })

/** What an Undo could not put back: what is there by now is newer, and stays. */
export const sayNotBack = (names: readonly string[], texts: Pick<Poe2Texts, 't'>): string =>
  sayJewelNews({ is: 'taken', name: names.join(', ') }, texts)

/** Over the map: the jewel that looks for its socket, or what came of the last one. */
export function SocketNews(
  props: SocketParts & {
    /** What is said when there is nothing of jewels. */
    children?: React.ReactNode
  }
): React.JSX.Element {
  const { jewels, act, texts } = props
  const { t } = texts
  const { choosing, asks, news, open } = jewels
  // In a tree without room for another, what the person chooses is which one comes out.
  const leaving = jewels.mine.filter(({ socket }) => asks?.among.includes(socket))
  // Two of the same name: on the tree each one says what it gives.
  const hasTwins = new Set(leaving.map(({ name }) => name)).size < leaving.length
  const isAsking = choosing !== undefined || open !== undefined
  useEffect(() => {
    if (!isAsking) {
      return
    }
    const leave = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        act({ name: 'playing-socket-close' })
      }
    }
    window.addEventListener('keydown', leave)
    return () => window.removeEventListener('keydown', leave)
  })
  if (choosing === undefined && !news) {
    return <>{props.children}</>
  }
  const happened = news ? (
    <>
      {sayJewelNews(news, texts)}
      {news.is === 'placed' || news.is === 'out' ? (
        <button type="button" onClick={() => act({ name: 'playing-unwear' })}>
          {t('undo')}
        </button>
      ) : null}
    </>
  ) : null
  return (
    <div className="point-clicked" role="status">
      {choosing !== undefined ? (
        <p className={leaving.length > 0 || news ? 'point-choice' : undefined}>
          {/* Of the jewel before this one, which still has its way back. */}
          {happened ? <span className="socket-news">{happened}</span> : null}
          <span>
            {sayChoosing(jewels, texts)}
            {hasTwins ? ` ${t('jewelPickOnTree')}` : null}
          </span>
          <span>
            {(hasTwins ? [] : leaving).map(({ socket, name }) => (
              <button
                key={socket}
                type="button"
                onClick={() => act({ name: 'playing-socket', id: socket })}
              >
                {t('jewelOutFor', { name })}
              </button>
            ))}
            <button type="button" onClick={() => act({ name: 'playing-socket-close' })}>
              {t('cancel')}
            </button>
          </span>
        </p>
      ) : (
        <p>{happened}</p>
      )}
    </div>
  )
}
