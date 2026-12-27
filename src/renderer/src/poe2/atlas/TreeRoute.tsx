import { useState } from 'react'
import {
  atlasWithin,
  planSteps,
  type AtlasPackage,
  type AtlasTree
} from '../../../../shared/poe2/atlas'
import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { Icon } from '../shell/Icon'
import { useTreeProgress } from './atlas-progress'
import { backChangesOnly, goBack, undoMade } from './atlas-routes'
import { useCurrentAtlas } from './atlas-store'
import { treeName } from './route-words'
import { RouteAsked } from './RouteAsked'
import { useAtlasWords } from './use-atlas-words'
import { useRouteRequest } from './use-route-request'

/** Under the map of one mechanic: its own route, and nothing that changes another tree. */
export function TreeRoute(props: { tree: AtlasTree; atlas: AtlasPackage }): React.JSX.Element {
  const { t } = useText()
  const { planTitle } = useAtlasWords()
  const { tree, atlas } = props
  const spoilers = usePoe2Preferences((state) => state.spoilers)
  const { plan, placed } = useTreeProgress(tree.id)
  const mine = useCurrentAtlas()
  const { canAsk, ask } = useRouteRequest(atlas)
  const [open, setOpen] = useState(false)
  const name = treeName(t, atlasWithin(atlas, spoilers), tree)
  const route = planSteps(plan).length > 0 ? plan : null
  const inUse = mine.routes?.find(({ id }) => id === mine.route)
  const isMadeHere = inUse?.by === 'app' && String(inUse.changed) === tree.id
  const canUndo = isMadeHere && placed.length === 0
  const send = (key: 'atlasSayMechanic' | 'atlasSayTreeBetter'): void => {
    ask(t(key, { name }), tree.id)
    setOpen(false)
  }
  return (
    <section className="atlas-choice" aria-label={t('atlasTreeRoute', { name })}>
      {route ? (
        <div className="atlas-in-use">
          <b>{t('atlasTreeNow', { name, route: planTitle(route) })}</b>
          <div className="buttons">
            <button
              type="button"
              className="secondary"
              aria-expanded={open}
              onClick={() => setOpen(!open)}
            >
              <Icon name="atlas" />
              {t('atlasTreeNew', { name })}
            </button>
            {backChangesOnly(mine, tree.id) ? (
              <button type="button" className="secondary" onClick={canUndo ? undoMade : goBack}>
                <Icon name="undo" />
                {t(canUndo ? 'undo' : 'atlasRouteBack')}
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
      {route?.origin === 'build' && !open ? (
        <div className="atlas-asked">
          <p>{t('atlasTreeByApp', { name })}</p>
          <button
            type="button"
            className="quiet"
            disabled={!canAsk}
            onClick={() => send('atlasSayTreeBetter')}
          >
            {canAsk ? t('atlasTreeAskBetter', { name }) : t('atlasBetterLater')}
          </button>
        </div>
      ) : null}
      <RouteAsked atlas={atlas} />
      {!route || open ? (
        <>
          <h2>{t('atlasTreeRoute', { name })}</h2>
          <div className="buttons">
            <button type="button" className="primary" onClick={() => send('atlasSayMechanic')}>
              {t('atlasTreeMake', { name })}
            </button>
          </div>
          <p className="muted">{t('atlasTreeAlone')}</p>
          {canAsk ? null : <p className="muted">{t('atlasWithoutAi')}</p>}
        </>
      ) : null}
    </section>
  )
}
