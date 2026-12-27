import { useRef, useState } from 'react'
import type { PlayingLevelLine } from '../../../../shared/poe2/windows/playing-level'
import { gemImage } from '../build/gem-look'
import { useMoveOnChange } from '../motion/use-motion'
import { ANOTHER, SHORT } from '../motion/use-opens'
import { GemStone } from '../shell/GemStone'
import { Icon } from '../shell/Icon'
import type { PlayingPart } from './playing-part'

function Drawing({ line }: { line: PlayingLevelLine }): React.JSX.Element {
  return line.gem === null ? (
    <Icon name={line.is === 'point' ? 'tree' : 'build'} size={22} />
  ) : (
    <GemStone name={line.gem} image={gemImage(line.gem)} support={line.is === 'support'} />
  )
}

/** What the build asks for since the last level the person did: facts of the build, until they say
 *  that it is done. Never over the game. */
export function PlayingLevel(
  props: PlayingPart & {
    /** Hears where it is, so that the tree under it moves aside. */
    place?: (element: HTMLElement | null) => void
  }
): React.JSX.Element | null {
  const { view, texts, act } = props
  const { levelNews } = view
  /** Only a small map asks for this: there the names come first, and the rest is one press away. */
  const [isOpen, setOpen] = useState(false)
  const list = useRef<HTMLUListElement>(null)
  useMoveOnChange(list, String(isOpen), ANOTHER, SHORT)
  if (!levelNews) {
    return null
  }
  const { of, level, title, lines, more } = levelNews
  const has = (is: PlayingLevelLine['is']): boolean => lines.some((line) => line.is === is)
  const done = (): void =>
    act({
      name: 'playing-level-done',
      of,
      level,
      point: has('point'),
      stage: has('stage'),
      skills: lines.flatMap(({ skill }) => (skill === null ? [] : [skill]))
    })
  return (
    <section
      ref={props.place}
      className="pl-level"
      data-open={isOpen}
      aria-label={title}
      role="status"
    >
      <h2>{title}</h2>
      <ul ref={list}>
        {lines.map((line) => (
          <li key={`${line.is} ${line.skill ?? ''}`} data-is={line.is}>
            <Drawing line={line} />
            <div>
              <small>{line.label}</small>
              <strong>{line.name}</strong>
              {line.detail === null ? null : <span>{line.detail}</span>}
            </div>
          </li>
        ))}
      </ul>
      <footer>
        <button type="button" className="action" onClick={done}>
          {texts.t('playLevelDone')}
        </button>
        <button
          type="button"
          className="pl-level-more"
          aria-expanded={isOpen}
          onClick={() => setOpen(!isOpen)}
        >
          {texts.t(isOpen ? 'playLevelLess' : 'playLevelDetails')}
        </button>
        {more > 0 ? <small>{texts.t('playLevelMore', { n: more })}</small> : null}
      </footer>
    </section>
  )
}
