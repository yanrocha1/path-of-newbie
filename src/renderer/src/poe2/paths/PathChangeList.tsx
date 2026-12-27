import type { PathChanges } from '../../../../shared/poe2/paths'
import { useGameWords } from '../game-tip/use-game-words'
import { useText } from '../i18n/use-text'
import { changeSaid } from './path-words'

const MOST_SHOWN = 4

/** What a path has unlike the original: the biggest decisions, and how many more there are. */
export function PathChangeList({ changes }: { changes: PathChanges }): React.JSX.Element {
  const text = useText()
  const { t } = text
  const words = useGameWords()
  const { list, moreStages } = changes
  const left = list.length - MOST_SHOWN
  if (list.length === 0) {
    return <p className="path-same">{t('pathSameAsOriginal')}</p>
  }
  const line = (change: (typeof list)[number], at: number): React.JSX.Element => (
    <li key={at}>{changeSaid(text, change, words)}</li>
  )
  return (
    <div className="path-changes">
      <ul aria-label={t('pathWhatChanges')}>{list.slice(0, MOST_SHOWN).map(line)}</ul>
      {left > 0 ? (
        <details>
          <summary>{t('pathMore', { n: left })}</summary>
          <ul>{list.slice(MOST_SHOWN).map(line)}</ul>
        </details>
      ) : null}
      {moreStages > 0 ? (
        <p>{t(moreStages === 1 ? 'pathMoreStageOne' : 'pathMoreStages', { n: moreStages })}</p>
      ) : null}
    </div>
  )
}
