import { useEffect } from 'react'
import { RecoverableRenderErrorBoundary } from '@/components/error-boundaries/RecoverableRenderErrorBoundary'
import { CURRENT_TRADE_LEAGUE } from '../../../../shared/poe2/trade'
import { askInConversation } from '../chat/ask-in-conversation'
import { CopiedItem } from '../copied-item/CopiedItem'
import { searchLike, useCopiedItem } from '../copied-item/copied-item-store'
import { askAboutCopied } from '../copied-item/copied-question'
import { useText } from '../i18n/use-text'
import { sayWorth } from '../prices/price-words'
import { TurnOnHere } from '../ready-to-play/TurnOnHere'
import { useDialog } from '../shell/dialog'
import { Ember } from '../shell/Ember'
import { Icon } from '../shell/Icon'
import { searchAgain, useLastValues } from './last-values-store'
import { sayAge } from './value-age'

/** The answer an item had, and of when it is. It looks for nothing until the person presses. */
export function KeptValue({ id }: { id: string }): React.JSX.Element | null {
  const texts = useText()
  const { t } = texts
  const { close } = useDialog()
  const value = useLastValues(({ values }) => values.find(({ card }) => card.id === id))
  const again = useLastValues((state) => (state.again?.id === id ? state.again : null))
  const asksSite = useCopiedItem(({ state }) => state?.asksSite)
  const isGone = !value
  useEffect(() => {
    // Another item took its place in the list, or the person forgot them all.
    if (isGone) {
      close()
    }
  }, [isGone, close])
  if (!value) {
    return null
  }
  const { card, at, league } = value
  const age = sayAge(at, texts)
  const isOfNow = league === CURRENT_TRADE_LEAGUE
  const why = again?.worth && again.worth.is !== 'failed' ? again.worth : null
  const news = why ? sayWorth(why, texts).value : t(again?.busy ? 'worthLooking' : 'valueNotFound')
  return (
    <div className="kept-value">
      <div className="value-when">
        <p>
          <b>{age === t('valueNoDate') ? age : t('valueWhen', { when: age })}</b>
          {isOfNow ? null : <small>{t('valuesOf', { league })}</small>}
        </p>
        {asksSite && isOfNow ? (
          <button
            type="button"
            className="action"
            disabled={again?.busy}
            onClick={() => searchAgain(id)}
          >
            <Icon name="sync" size={16} />
            {t('valueAgain')}
          </button>
        ) : null}
      </div>
      {asksSite === false && isOfNow ? <TurnOnHere id="value" /> : null}
      <div role="status">
        {again ? (
          <p className="value-news">
            {again.busy ? <Ember moving size={20} /> : null}
            <span>
              {news}
              {again.busy ? null : `. ${t('valueKept')}`}
            </span>
          </p>
        ) : null}
      </div>
      <RecoverableRenderErrorBoundary
        boundaryId="poe2.kept-value"
        surface="workspace-shell"
        resetKey={id}
        title={t('crashed')}
        description={t('crashedHint')}
      >
        <CopiedItem
          card={card}
          texts={texts}
          past
          onAsk={() => {
            close()
            askInConversation(askAboutCopied(card, texts))
          }}
          onSearch={() => searchLike(card)}
        />
      </RecoverableRenderErrorBoundary>
    </div>
  )
}
