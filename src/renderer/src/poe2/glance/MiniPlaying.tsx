import type { PlayingView } from '../../../../shared/poe2/windows/playing'
import type { Poe2Texts } from '../i18n/texts'
import { NextSet } from '../playing/NextSet'
import { isCountToAsk } from '../playing/count-to-ask'
import { act } from './MiniNotice'

/** The panel in two lines: the level, the next point and what is missing most. */
export function MiniPlaying(props: {
  view: PlayingView
  texts: Poe2Texts
  /** The clicks go to the game: nothing here can be pressed. */
  still: boolean
}): React.JSX.Element {
  const { view, texts, still } = props
  const { t } = texts
  const { level, next, tree } = view
  const id = tree?.ahead[0]
  const [lack] = view.lacks ?? []
  return (
    <section className="mini-playing" aria-label={t('playing')}>
      <b className="mini-level" title={t('playLevel')}>
        {level ?? '?'}
      </b>
      <div>
        <small>{next ? t('playNextPoint') : (view.stage ?? view.who)}</small>
        <strong>
          {next?.name ??
            (tree
              ? t(isCountToAsk(tree) ? (tree.unseen ? 'playWho' : 'playHowMany') : 'playAllTaken')
              : view.name)}
        </strong>
      </div>
      {next && tree?.markable && id !== undefined && !still ? (
        <button
          type="button"
          className="mini-take"
          onClick={() => act({ name: 'playing-take', id })}
        >
          {t('playTook')}
        </button>
      ) : null}
      <NextSet next={next?.sets} texts={texts} />
      {tree?.doubt ? (
        <p role="status" data-whole={tree.unseen}>
          {tree.doubt}
        </p>
      ) : lack ? (
        <p data-basis={lack.basis}>{lack.title}</p>
      ) : null}
    </section>
  )
}
