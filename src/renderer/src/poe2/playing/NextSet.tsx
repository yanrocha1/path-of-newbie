import type { PlayingNextSet } from '../../../../shared/poe2/windows/playing-sets'
import type { Poe2Texts } from '../i18n/texts'
import { SetMark } from '../system/SetMark'
import { setWords } from './next-set'
import '../styles/poe2-sets.css'

/** In which set of weapons to put the next point. Nothing in a build without them. */
export function NextSet(props: {
  next: PlayingNextSet | undefined
  texts: Pick<Poe2Texts, 't'>
}): React.JSX.Element | null {
  const { next, texts } = props
  return next ? (
    <div className="next-set">
      {next.set === 0
        ? null
        : [next.set, ...(next.also ? [next.also.set] : [])].map((set) => (
            <SetMark key={set} set={set} size="small" />
          ))}
      <span>{setWords(texts, next)}</span>
    </div>
  ) : null
}
