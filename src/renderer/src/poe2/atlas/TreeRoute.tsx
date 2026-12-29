import { useState } from 'react'
import {
  atlasWithin,
  planSteps,
  type AtlasPackage,
  type AtlasTree
} from '../../../../shared/poe2/atlas'
import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { Button } from '../system/Button'
import { useTreeProgress } from './atlas-progress'
import { backChangesOnly, goBack, undoMade } from './atlas-routes'
import { useCurrentAtlas } from './atlas-store'
import { treeName } from './route-words'
import { useAtlasWords } from './use-atlas-words'
import { useRouteRequest } from './use-route-request'

/** The route of one mechanic: its own route, and nothing that changes another tree. */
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
    <section className="mr-part ar-route" aria-label={t('atlasTreeRoute', { name })}>
      {route ? (
        <>
          <h3>{t('atlasTreeNow', { name, route: planTitle(route) })}</h3>
          <div className="mr-line">
            <Button symbol="atlas" aria-expanded={open} onClick={() => setOpen(!open)}>
              {t('atlasTreeNew', { name })}
            </Button>
            {backChangesOnly(mine, tree.id) ? (
              <Button symbol="undo" onClick={canUndo ? undoMade : goBack}>
                {t(canUndo ? 'undo' : 'atlasRouteBack')}
              </Button>
            ) : null}
          </div>
        </>
      ) : null}
      {route?.origin === 'build' && !open ? (
        <>
          <p className="mr-quiet">{t('atlasTreeByApp', { name })}</p>
          <Button disabled={!canAsk} onClick={() => send('atlasSayTreeBetter')}>
            {canAsk ? t('atlasTreeAskBetter', { name }) : t('atlasBetterLater')}
          </Button>
        </>
      ) : null}
      {!route || open ? (
        <>
          <h3>{t('atlasTreeRoute', { name })}</h3>
          <Button kind="main" onClick={() => send('atlasSayMechanic')}>
            {t('atlasTreeMake', { name })}
          </Button>
          <p className="mr-quiet">{t('atlasTreeAlone')}</p>
          {canAsk ? null : <p className="mr-quiet">{t('atlasWithoutAi')}</p>}
        </>
      ) : null}
    </section>
  )
}
