import frame1 from '../assets/brand/chama-1.webp'
import frame2 from '../assets/brand/chama-2.webp'
import frame3 from '../assets/brand/chama-3.webp'
import '../styles/poe2-ember.css'

/** The flame of the candle bot, for loading, syncing and empty notices; never a symbol of the AI. Decorative: the text beside it informs. */
export function Ember(props: { moving?: boolean; size?: number }): React.JSX.Element {
  const { moving = false, size = 72 } = props
  const frame = (src: string, className?: string): React.JSX.Element => (
    <img src={src} className={className} width={size} height={size} alt="" />
  )
  return (
    <span className="poe2-ember" aria-hidden="true">
      {frame(frame2, moving ? 'poe2-ember-2' : undefined)}
      {moving ? frame(frame1, 'poe2-ember-1') : null}
      {moving ? frame(frame3, 'poe2-ember-3') : null}
    </span>
  )
}
