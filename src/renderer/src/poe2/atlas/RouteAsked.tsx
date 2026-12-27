import { atlasWithin, type AtlasPackage } from '../../../../shared/poe2/atlas'
import { useBring } from '../bring/bring-state'
import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useShownChat } from '../windows/shown-chat'
import { forgetAsking } from './ask-ai'
import { treeName } from './route-words'
import { useRouteAsked, useRouteRequest } from './use-route-request'

/** The question the person sent, while it is not answered: it waits its turn, or nobody answered. It
 *  says which tree it is of, for the person may be at another one by now. */
export function RouteAsked({ atlas }: { atlas: AtlasPackage }): React.JSX.Element | null {
  const { t } = useText()
  const asking = useBring((state) => (state.askedAlone ? state.asking : null))
  const spoilers = usePoe2Preferences((state) => state.spoilers)
  const { status, question, problem } = useShownChat()
  const { sent, tree: asked } = useRouteAsked()
  const { make } = useRouteRequest(atlas)
  const trees = atlasWithin(atlas, spoilers)
  const tree = trees.find(({ id }) => id === asked)
  const name = tree && treeName(t, trees, tree)
  const of = name === undefined ? '' : `${t('atlasAskedTree', { name })} `
  if (asking !== null) {
    return (
      <div className="atlas-asked" role="status">
        <p>
          {asking === sent ? of : ''}
          {t(status === 'answering' ? 'atlasAskWaits' : 'atlasAskHeld')}
        </p>
        <button type="button" className="quiet" onClick={forgetAsking}>
          {t('atlasAskForget')}
        </button>
      </div>
    )
  }
  if (sent === null || question !== sent) {
    return null
  }
  if (status === 'answering') {
    return (
      <p className="atlas-asked" role="status">
        {of}
        {t('atlasAskMaking')}
      </p>
    )
  }
  return problem === null ? null : (
    <div className="atlas-asked" role="status">
      <p>
        {of}
        {t('atlasAskFailed')}
      </p>
      <button type="button" className="secondary" onClick={() => make(asked)}>
        {name === undefined ? t('atlasMakeWithoutAi') : t('atlasTreeWithoutAi', { name })}
      </button>
    </div>
  )
}
