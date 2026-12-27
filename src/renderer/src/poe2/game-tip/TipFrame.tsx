import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { TipView } from '../../../../shared/poe2/windows/tip-view'
import type { Poe2Texts } from '../i18n/texts'
import { Icon } from '../shell/Icon'
import { TipCard } from './TipCard'
import { placeTip, type TipPlace } from './tip-place'
import { closeTip, useTip } from './tip-store'
import { TIP_ID } from './use-tip-anchor'

/** The keyboard brings the piece into view just after opening its hint; that scroll closes nothing. */
const ARRIVING_MS = 250

/** One hint for the whole window, over everything and out of the mouse's way. It knows nothing of the
 *  app, so that the second window has the same one. */
export function TipFrame(props: {
  view: TipView | null
  texts: Pick<Poe2Texts, 't'>
}): React.JSX.Element | null {
  const { view } = props
  const { t } = props.texts
  const tip = useTip((state) => state.tip)
  const card = useRef<HTMLDivElement>(null)
  const [place, setPlace] = useState<(TipPlace & { cut: boolean }) | null>(null)
  const [moved, setMoved] = useState(0)

  useLayoutEffect(() => {
    const element = card.current
    const box = tip?.boxOf()
    if (!element || !tip) {
      return
    }
    if (!box) {
      closeTip()
      return
    }
    element.style.maxHeight = 'none'
    const { width, height } = element.getBoundingClientRect()
    const window = { width: innerWidth, height: innerHeight }
    const next = placeTip(box, { width, height }, window, tip.leftEdge?.() ?? null)
    setPlace({ ...next, cut: height > next.maxHeight })
    element.style.maxHeight = `${next.maxHeight}px`
  }, [tip, view, moved])

  const isOpen = tip !== null
  useEffect(() => {
    if (!isOpen) {
      return
    }
    const isInside = (target: EventTarget | null): boolean =>
      target instanceof Node && card.current?.contains(target) === true
    const onScroll = (event: Event): void => {
      const { tip: now } = useTip.getState()
      if (isInside(event.target) || !now) {
        return
      }
      if (event.type === 'scroll' && performance.now() - now.at < ARRIVING_MS) {
        setMoved((count) => count + 1)
      } else {
        closeTip()
      }
    }
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') {
        return
      }
      if (useTip.getState().tip?.pinned) {
        event.preventDefault()
        event.stopPropagation()
      }
      closeTip()
    }
    const onPress = (event: PointerEvent): void => {
      const { tip: now } = useTip.getState()
      const { clientX: x, clientY: y } = event
      const box = now?.boxOf()
      const isOnPiece = box && x >= box.left && x <= box.right && y >= box.top && y <= box.bottom
      // A press on the piece itself is its own click, which lets go of the hint.
      if (now?.pinned && !isInside(event.target) && !isOnPiece) {
        closeTip()
      }
    }
    window.addEventListener('scroll', onScroll, { capture: true, passive: true })
    window.addEventListener('wheel', onScroll, { capture: true, passive: true })
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('pointerdown', onPress, true)
    window.addEventListener('blur', closeTip)
    window.addEventListener('resize', closeTip)
    return () => {
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('wheel', onScroll, true)
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('pointerdown', onPress, true)
      window.removeEventListener('blur', closeTip)
      window.removeEventListener('resize', closeTip)
    }
  }, [isOpen])

  const isRead = tip?.pinned === true && tip.byKeyboard
  useEffect(() => {
    if (!isRead) {
      return
    }
    const before = document.activeElement
    const element = card.current
    element?.focus({ preventScroll: true })
    return () => {
      if (
        before instanceof HTMLElement &&
        (document.activeElement === document.body || element?.contains(document.activeElement))
      ) {
        before.focus({ preventScroll: true })
        // Coming back to the piece is not asking for its hint again.
        if (!useTip.getState().tip?.pinned) {
          closeTip()
        }
      }
    }
  }, [isRead])

  if (!tip || !view) {
    return null
  }
  return (
    <div
      ref={card}
      id={TIP_ID}
      className="game-tip"
      role={tip.pinned ? 'dialog' : 'tooltip'}
      aria-label={tip.pinned ? view.title : undefined}
      tabIndex={tip.pinned ? -1 : undefined}
      data-tone={view.tone}
      data-pinned={tip.pinned || undefined}
      data-cut={place?.cut || undefined}
      style={{ left: place?.left ?? 0, top: place?.top ?? 0, maxHeight: place?.maxHeight }}
    >
      {tip.pinned ? (
        <button type="button" className="tip-close" aria-label={t('tipClose')} onClick={closeTip}>
          <Icon name="close" size={18} />
        </button>
      ) : null}
      <TipCard view={view} t={t} />
      {place?.cut && !tip.pinned ? <p className="tip-more">{t('tipPinToRead')}</p> : null}
    </div>
  )
}
