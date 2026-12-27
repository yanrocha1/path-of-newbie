import { useMemo } from 'react'
import type { PlayingGem } from '../../../../shared/poe2/windows/playing'
import { isAuthored } from '../game-tip/author-tip'
import { AuthorMark } from '../game-tip/AuthorMark'
import { useTipPiece } from '../game-tip/use-tip-anchor'
import { GemStone } from '../shell/GemStone'
import { Icon } from '../shell/Icon'
import { gemImage } from '../build/gem-look'
import type { PlayingPart } from './playing-part'

const MOST_CHANGES = 4

function Changes(props: {
  names: readonly string[]
  sign: '+' | '−'
  texts: PlayingPart['texts']
}): React.JSX.Element | null {
  const { names, sign, texts } = props
  const more = names.length - MOST_CHANGES
  return names.length === 0 ? null : (
    <p className={sign === '+' ? 'gain' : 'loss'}>
      <b>{sign}</b> {names.slice(0, MOST_CHANGES).join(', ')}
      {more > 0 ? ` ${texts.t('playMore', { n: more })}` : ''}
    </p>
  )
}

function Gem(props: {
  gem: PlayingGem
  support?: boolean
  t: PlayingPart['texts']['t']
  children: React.ReactNode
}): React.JSX.Element {
  const { gem, support, children } = props
  const subject = useMemo(() => gem.tip && ({ kind: 'ready', view: gem.tip } as const), [gem.tip])
  return (
    <div {...useTipPiece(subject)}>
      <GemStone name={gem.english} image={gemImage(gem.english)} support={support} />
      {children}
      {isAuthored(gem.tip) ? <AuthorMark label={props.t('authorTip')} /> : null}
    </div>
  )
}

const isOpened = (box: HTMLElement | null): void => box?.focus()

/** Put away until it is asked for: the main skill, what the next stage changes in it, and the rare
 *  words about the path. */
export function PlayingSkill(props: PlayingPart & { onClose: () => void }): React.JSX.Element {
  const { view, texts, act, onClose } = props
  const { t } = texts
  const { skill, milestone, tree } = view
  const { giveBack = 0, offPath = 0 } = tree ?? {}
  const notes = [
    tree?.doubt ?? null,
    offPath > 0 ? t(offPath === 1 ? 'playOffPathOne' : 'playOffPath', { n: offPath }) : null,
    giveBack > 0 ? t(giveBack === 1 ? 'playGiveBackOne' : 'playGiveBack', { n: giveBack }) : null
  ].filter((note) => note !== null)
  return (
    <section
      className="pl-skill"
      aria-label={t('playSkill')}
      tabIndex={-1}
      ref={isOpened}
      onKeyDown={(event) => event.key === 'Escape' && onClose()}
    >
      <button type="button" className="pl-close" aria-label={t('close')} onClick={onClose}>
        <Icon name="close" size={18} />
      </button>
      {skill ? (
        <div className="pl-gem">
          <Gem gem={skill} t={t}>
            <strong>
              {skill.name}{' '}
              {skill.level === null ? null : <small>{t('phaseLevel', { n: skill.level })}</small>}
            </strong>
          </Gem>
          <ul>
            {skill.supports.map((support, index) => (
              <li key={index}>
                <Gem gem={support} support t={t}>
                  <span>{support.name}</span>
                </Gem>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="pl-quiet">{t('playNoSkill')}</p>
      )}
      {view.example ? null : (
        <div className="pl-change">
          <h3>{milestone ? t('playAtStage', { phase: milestone.stage }) : t('playNoMilestone')}</h3>
          {milestone && milestone.comesIn.length + milestone.goesOut.length === 0 ? (
            <p>{t('playSkillSame')}</p>
          ) : null}
          <Changes names={milestone?.comesIn ?? []} sign="+" texts={texts} />
          <Changes names={milestone?.goesOut ?? []} sign="−" texts={texts} />
        </div>
      )}
      {notes.length > 0 ? (
        <ul className="pl-notes">
          {notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      ) : null}
      {view.canUndo || view.byHand ? (
        <p className="pl-actions">
          {view.canUndo ? (
            <button type="button" className="action" onClick={() => act({ name: 'playing-undo' })}>
              {t('undo')}
            </button>
          ) : null}
          {view.byHand ? (
            <button
              type="button"
              className="action"
              onClick={() => act({ name: 'playing-forget' })}
            >
              {t('playForget')}
            </button>
          ) : null}
        </p>
      ) : null}
    </section>
  )
}
