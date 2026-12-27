import { moveOnce, playMoment } from '../motion/motion'

const LIGHTS_MS = 900

/** A point just taken catches fire: a warm light grows on it and goes out, and a thin ring leaves. */
export function lightPoint(place: HTMLElement | null): void {
  const [glow, ring] = place?.children ?? []
  playMoment('point', () => [
    moveOnce(
      glow,
      [
        { opacity: 0, transform: 'scale(0.35)' },
        { opacity: 1, transform: 'scale(0.9)', offset: 0.25 },
        { opacity: 0, transform: 'scale(1.1)' }
      ],
      { duration: LIGHTS_MS, easing: 'ease-out' }
    ),
    moveOnce(
      ring,
      [
        { opacity: 1, transform: 'scale(0.4)' },
        { opacity: 0, transform: 'scale(1)' }
      ],
      { duration: LIGHTS_MS * 0.7 }
    )
  ])
}
