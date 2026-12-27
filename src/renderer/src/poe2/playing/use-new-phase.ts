import { useLayoutEffect, useRef, type RefObject } from 'react'
import type { PlayingView } from '../../../../shared/poe2/windows/playing'
import { moveOnce, playMoment } from '../motion/motion'

/** How something new comes in here. */
const ARRIVES = [
  { opacity: 0, transform: 'translateX(-14px)' },
  { opacity: 1, transform: 'none' }
]
const ARRIVING = 420

/** Another level changed what is to be done: its block comes in as the words of a new phase do. */
export function useNewLevel(panel: RefObject<HTMLElement | null>, view: PlayingView): void {
  const { levelNews } = view
  const key = levelNews ? `${levelNews.of} ${levelNews.level}` : null
  const last = useRef(key)
  useLayoutEffect(() => {
    if (key !== null && key !== last.current) {
      moveOnce(panel.current?.querySelector('.pl-level'), ARRIVES, { duration: ARRIVING })
    }
    last.current = key
  }, [panel, key])
}

/** The character reached another phase of the build: the ring flares up and says the new way. Rare,
 *  so it is seen from afar. Looking at another phase is not reaching it. */
export function useNewPhase(top: RefObject<HTMLElement | null>, view: PlayingView): void {
  const { tree, who, name, byHand, following } = view
  const stage = (byHand || following) && tree ? tree.stage : null
  const build = `${who} ${name} ${tree?.stages.length ?? 0}`
  const last = useRef({ build, stage })
  useLayoutEffect(() => {
    const before = last.current
    last.current = { build, stage }
    if (
      before.build !== build ||
      before.stage === null ||
      stage === null ||
      stage <= before.stage
    ) {
      return
    }
    const find = (what: string): Element | null => top.current?.querySelector(what) ?? null
    const ring = find('.pl-ring')
    playMoment('phase', () => [
      moveOnce(
        ring,
        [
          { opacity: 0, transform: 'scale(0.5)' },
          { opacity: 1, transform: 'scale(1)', offset: 0.28 },
          { opacity: 0, transform: 'scale(1.22)' }
        ],
        { duration: 960, easing: 'ease-out', pseudoElement: '::before' }
      ),
      moveOnce(
        ring,
        [
          { opacity: 0, transform: 'scale(0.98)', offset: 0 },
          { opacity: 1, transform: 'scale(1)', offset: 0.15 },
          { opacity: 0, transform: 'scale(1.5)' }
        ],
        { duration: 860, easing: 'ease-out', pseudoElement: '::after' }
      ),
      moveOnce(
        ring,
        [{ transform: 'none' }, { transform: 'scale(1.07)', offset: 0.3 }, { transform: 'none' }],
        { duration: 620, easing: 'ease-in-out' }
      ),
      moveOnce(find('.pl-way'), ARRIVES, { duration: ARRIVING, delay: 160 }),
      moveOnce(find('.eyebrow'), ARRIVES, { duration: ARRIVING, delay: 240 })
    ])
  }, [top, build, stage])
}
