import { useEffect, useId, useRef } from 'react'
import { closeTip, dropTip, leaveTip, pinTip, showTip, useTip, type TipAnchor } from './tip-store'
import type { TipSubject } from './tip-view'

export const TIP_ID = 'poe2-game-tip'

type AnchorProps = Pick<
  React.HTMLAttributes<HTMLElement>,
  'onPointerOver' | 'onPointerOut' | 'onFocus' | 'onBlur' | 'onClick' | 'aria-describedby'
>

/** Spread on whatever a hint is about: it opens with the mouse, the keyboard and a touch, and a click
 *  holds it. A piece inside another one answers for itself. */
export function useTipAnchor(
  subject: TipSubject | null,
  own: Pick<AnchorProps, 'onClick' | 'onFocus'> = {},
  /** The part of the page the hint keeps to, so as not to cover what is beside it. */
  within?: string
): AnchorProps {
  const owner = useId()
  const element = useRef<HTMLElement | null>(null)
  const isOpen = useTip(({ tip }) => tip?.owner === owner)
  useEffect(() => () => dropTip(owner), [owner])
  useEffect(() => {
    if (!subject) {
      dropTip(owner)
    }
  }, [subject, owner])
  if (!subject) {
    return own
  }
  const anchorAt = (target: HTMLElement): TipAnchor => {
    element.current = target
    return {
      owner,
      subject,
      boxOf: () => (element.current?.isConnected ? element.current.getBoundingClientRect() : null),
      ...(within && {
        leftEdge: () => element.current?.closest(within)?.getBoundingClientRect().left ?? null
      })
    }
  }
  return {
    onPointerOver: (event) => {
      event.stopPropagation()
      if (event.pointerType === 'mouse' && event.buttons === 0) {
        showTip(anchorAt(event.currentTarget))
      }
    },
    onPointerOut: (event) => {
      event.stopPropagation()
      leaveTip(owner)
    },
    onFocus: (event) => {
      event.stopPropagation()
      own.onFocus?.(event)
      if (event.currentTarget.matches(':focus-visible')) {
        showTip(anchorAt(event.currentTarget))
      }
    },
    onBlur: () => leaveTip(owner),
    onClick: (event) => {
      event.stopPropagation()
      own.onClick?.(event)
      const { tip } = useTip.getState()
      if (tip?.owner === owner && tip.pinned) {
        closeTip()
      } else {
        // No mouse button behind it: the click came from the keyboard.
        pinTip(anchorAt(event.currentTarget), event.detail === 0)
      }
    },
    ...(isOpen && { 'aria-describedby': TIP_ID })
  }
}

/** The same for a piece that is not a button, so the keyboard reaches it too. */
export function useTipPiece(subject: TipSubject | null): React.HTMLAttributes<HTMLElement> {
  const anchor = useTipAnchor(subject)
  return subject
    ? {
        ...anchor,
        tabIndex: 0,
        role: 'button',
        onKeyDown: (event) => {
          if (
            event.target === event.currentTarget &&
            (event.key === 'Enter' || event.key === ' ')
          ) {
            event.preventDefault()
            event.currentTarget.click()
          }
        }
      }
    : {}
}
