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
import { ListRow, Rows } from '../system/Rows'
import { ofTree } from './atlas-progress'
import { useRecommended } from './atlas-recommended'
import { canGoBack, goBack, putInUse, undoMade } from './atlas-routes'
import { useCurrentAtlas } from './atlas-store'
import { Emblem } from './AtlasTrees'
import { forWhom, treeName } from './route-words'
import { useRouteTitle } from './use-atlas-words'
import { useRouteRequest } from './use-route-request'

function Mechanics(props: {
  trees: readonly AtlasTree[]
  onPick: (tree: AtlasTree) => void
}): React.JSX.Element {
  const { t } = useText()
  return (
    <Rows label={t('atlasWhichFirst')}>
      {props.trees.map((tree) => {
        const line = forWhom(tree)
        return (
          <ListRow
            key={tree.id}
            picture={<Emblem tree={tree} />}
            title={treeName(t, props.trees, tree)}
            text={line && t(line)}
            onPress={() => props.onPick(tree)}
          />
        )
      })}
    </Rows>
  )
}

/** The route in use, the way back, and the others kept. */
function RouteInUse({ onNew }: { onNew: () => void }): React.JSX.Element {
  const { t } = useText()
  const titleOf = useRouteTitle()
  const atlas = useCurrentAtlas()
  const [open, setOpen] = useState(false)
  const now = atlas.routes?.find(({ id }) => id === atlas.route)
  const others = (atlas.routes ?? []).filter(({ id, offered }) => !offered && id !== atlas.route)
  const isByApp = now?.by === 'app' && now.changed.length === 1
  const made = isByApp ? atlas.trees[now.changed[0] ?? ''] : undefined
  const canUndo = made?.placed.length === 0 && canGoBack(atlas)
  return (
    <>
      {now ? <h3>{titleOf(now)}</h3> : null}
      <div className="mr-line">
        <Button symbol="atlas" onClick={onNew}>
          {t('atlasNewRoute')}
        </Button>
        {canUndo || canGoBack(atlas) ? (
          <Button symbol="undo" onClick={canUndo ? undoMade : goBack}>
            {t(canUndo ? 'undo' : 'atlasRouteBack')}
          </Button>
        ) : null}
        {others.length > 0 ? (
          <Button kind="word" aria-expanded={open} onClick={() => setOpen(!open)}>
            {t('atlasKeptRoutes', { n: others.length })}
          </Button>
        ) : null}
      </div>
      {open && others.length > 0 ? (
        <Rows label={t('atlasKeptRoutes', { n: others.length })}>
          {others.toReversed().map((route) => (
            <ListRow
              key={route.id}
              title={titleOf(route)}
              onPress={() => {
                putInUse(route.id)
                setOpen(false)
              }}
            />
          ))}
        </Rows>
      ) : null}
    </>
  )
}

/** Which mechanic comes first. Here there is a choice, unlike in the main tree. */
export function RouteChoice({ atlas }: { atlas: AtlasPackage }): React.JSX.Element | null {
  const { t } = useText()
  useRecommended()
  const spoilers = usePoe2Preferences((state) => state.spoilers)
  const mine = useCurrentAtlas()
  const { canAsk, ask } = useRouteRequest(atlas)
  const [open, setOpen] = useState(false)
  const [picking, setPicking] = useState(false)
  const trees = atlasWithin(atlas, spoilers).filter(({ kind }) => kind === 'mechanic')
  if (trees.length === 0) {
    return null
  }
  const hasRoute = trees.some(({ id }) => planSteps(ofTree(mine, id).plan).length > 0)
  const inUse = mine.routes?.find(({ id }) => id === mine.route)
  const close = (): void => {
    setOpen(false)
    setPicking(false)
  }
  const pick = (tree: AtlasTree): void => {
    ask(t('atlasSayMechanic', { name: treeName(t, trees, tree) }), tree.id)
    close()
  }
  const isAsking = !hasRoute || open
  return (
    <section className="mr-part ar-route" aria-label={t('atlasWhichFirst')}>
      {hasRoute ? <RouteInUse onNew={() => setOpen(!open)} /> : null}
      {hasRoute && inUse?.by === 'app' && !open ? (
        <>
          <p className="mr-quiet">{t('atlasMadeByApp')}</p>
          <Button disabled={!canAsk} onClick={() => ask(t('atlasSayBetter'), null)}>
            {t(canAsk ? 'atlasAskBetter' : 'atlasBetterLater')}
          </Button>
        </>
      ) : null}
      {isAsking ? (
        <>
          <h3>{t('atlasWhichFirst')}</h3>
          <div className="mr-line">
            <Button aria-expanded={picking} onClick={() => setPicking(!picking)}>
              {t('atlasIChoose')}
            </Button>
            <Button
              onClick={() => {
                ask(t('atlasSayYouMake'), null)
                close()
              }}
            >
              {t('atlasYouMake')}
            </Button>
          </div>
          {picking ? (
            <>
              <p className="mr-quiet">{t('atlasPickHelp')}</p>
              <Mechanics trees={trees} onPick={pick} />
            </>
          ) : null}
          {canAsk ? null : <p className="mr-quiet">{t('atlasWithoutAi')}</p>}
        </>
      ) : null}
    </section>
  )
}
