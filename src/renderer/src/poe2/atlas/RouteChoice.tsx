import { useState } from 'react'
import {
  atlasWithin,
  planSteps,
  type AtlasPackage,
  type AtlasTree
} from '../../../../shared/poe2/atlas'
import { GameArtImage, useGameArt } from '../art/game-art/GameArtImage'
import { hasGameArt } from '../art/game-art/game-art'
import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { Icon } from '../shell/Icon'
import { ofTree } from './atlas-progress'
import { useRecommended } from './atlas-recommended'
import { canGoBack, goBack, putInUse, undoMade } from './atlas-routes'
import { useCurrentAtlas } from './atlas-store'
import { forWhom, treeName } from './route-words'
import { RouteAsked } from './RouteAsked'
import { useRouteTitle } from './use-atlas-words'
import { useRouteRequest } from './use-route-request'

function Mechanics(props: {
  trees: readonly AtlasTree[]
  onPick: (tree: AtlasTree) => void
}): React.JSX.Element {
  const { t } = useText()
  useGameArt()
  return (
    <div className="atlas-mechanics">
      {props.trees.map((tree) => {
        const art = { kind: 'emblem', name: tree.icon ?? '' } as const
        const line = forWhom(tree)
        return (
          <button key={tree.id} type="button" onClick={() => props.onPick(tree)}>
            <span className="emblem">
              {hasGameArt(art) ? (
                <GameArtImage layers={[{ art }]} size={48} />
              ) : (
                <Icon name="atlas" size={26} />
              )}
            </span>
            <span>
              <b>{treeName(t, props.trees, tree)}</b>
              {line ? <small>{t(line)}</small> : null}
            </span>
          </button>
        )
      })}
    </div>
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
      <div className="atlas-in-use">
        {now ? <b>{titleOf(now)}</b> : null}
        <div className="buttons">
          <button type="button" className="secondary" onClick={onNew}>
            <Icon name="atlas" />
            {t('atlasNewRoute')}
          </button>
          {canUndo ? (
            <button type="button" className="secondary" onClick={undoMade}>
              <Icon name="undo" />
              {t('undo')}
            </button>
          ) : canGoBack(atlas) ? (
            <button type="button" className="secondary" onClick={goBack}>
              <Icon name="undo" />
              {t('atlasRouteBack')}
            </button>
          ) : null}
          {others.length > 0 ? (
            <button
              type="button"
              className="quiet"
              aria-expanded={open}
              onClick={() => setOpen(!open)}
            >
              {t('atlasKeptRoutes', { n: others.length })}
            </button>
          ) : null}
        </div>
      </div>
      {open && others.length > 0 ? (
        <div className="named-points">
          {others.toReversed().map((route) => (
            <button
              key={route.id}
              type="button"
              onClick={() => {
                putInUse(route.id)
                setOpen(false)
              }}
            >
              {titleOf(route)}
            </button>
          ))}
        </div>
      ) : null}
    </>
  )
}

/** Under the map: which mechanic comes first. Here there is a choice, unlike in the main tree. */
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
    <section className="atlas-choice" aria-label={t('atlasWhichFirst')}>
      {hasRoute ? <RouteInUse onNew={() => setOpen(!open)} /> : null}
      {hasRoute && inUse?.by === 'app' && !open ? (
        <div className="atlas-asked">
          <p>{t('atlasMadeByApp')}</p>
          <button
            type="button"
            className="quiet"
            disabled={!canAsk}
            onClick={() => ask(t('atlasSayBetter'), null)}
          >
            {t(canAsk ? 'atlasAskBetter' : 'atlasBetterLater')}
          </button>
        </div>
      ) : null}
      <RouteAsked atlas={atlas} />
      {isAsking ? (
        <>
          <h2>{t('atlasWhichFirst')}</h2>
          <div className="buttons">
            <button
              type="button"
              className="primary"
              aria-expanded={picking}
              onClick={() => setPicking(!picking)}
            >
              {t('atlasIChoose')}
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() => {
                ask(t('atlasSayYouMake'), null)
                close()
              }}
            >
              {t('atlasYouMake')}
            </button>
          </div>
          {picking ? (
            <>
              <p className="muted">{t('atlasPickHelp')}</p>
              <Mechanics trees={trees} onPick={pick} />
            </>
          ) : null}
          {canAsk ? null : <p className="muted">{t('atlasWithoutAi')}</p>}
        </>
      ) : null}
    </section>
  )
}
