import type { Poe2Texts } from '../i18n/texts'
import '../styles/poe2-sets.css'

/** Which colour is each set of weapons, in one line beside the buttons of the map. */
export function SetsKey(props: {
  place: React.Ref<HTMLElement>
  texts: Pick<Poe2Texts, 't'>
}): React.JSX.Element {
  return (
    <small ref={props.place} className="pl-sets">
      {([1, 2] as const).map((set) => (
        <span key={set}>
          <span className="set-marks" aria-hidden="true">
            <i data-set={set}>{set}</i>
          </span>
          {props.texts.t('setShort', { n: set })}
        </span>
      ))}
    </small>
  )
}
