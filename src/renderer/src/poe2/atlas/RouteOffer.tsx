import { useMemo } from 'react'
import { atlasWithin, planSteps, pointsUsed, textWithin } from '../../../../shared/poe2/atlas'
import { NO_ROUTE } from '../../../../shared/poe2/atlas-tools/route-receipt'
import { ChangeLine } from '../chat/ChangeLine'
import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { Icon } from '../shell/Icon'
import { useAtlasData } from './atlas-data'
import { showAtlas } from './atlas-place'
import { ofTree } from './atlas-progress'
import { canGoBack, goBack, isSamePlan, putInUse } from './atlas-routes'
import { useAtlasId, useCurrentAtlas } from './atlas-store'
import { isAtlasInDoubt } from './atlas-whose'
import { useCampaign } from './campaign'
import { treeName } from './route-words'
import { useAtlasWords, useRouteTitle } from './use-atlas-words'
import '../styles/poe2-route-offer.css'

const FIRST = 3

/** A whole route the AI made in the conversation: one click puts it in use, and one takes it back. */
export function RouteOffer({
  id,
  isDone = false
}: {
  id: string
  /** Put in use at once, because the person asked for it. */
  isDone?: boolean
}): React.JSX.Element | null {
  const { t } = useText()
  const titleOf = useRouteTitle()
  const { pointTitle } = useAtlasWords()
  const mine = useCurrentAtlas()
  const atlasId = useAtlasId()
  const atlas = useAtlasData((state) => state.atlas)
  const isRead = useAtlasData((state) => state.pointsRead)
  const spoilers = usePoe2Preferences((state) => state.spoilers)
  const isOver = useCampaign(({ answer }) => answer === 'done')
  const trees = useMemo(() => (atlas ? atlasWithin(atlas, spoilers) : []), [atlas, spoilers])
  const route = mine.routes?.find((one) => one.id === id)
  if (!isRead) {
    return null
  }
  const nameOf = (tree: (typeof trees)[number]): string => treeName(t, trees, tree)
  const alone = route?.changed.length === 1 ? route.changed[0] : undefined
  const only = trees.find((tree) => tree.id === alone && tree.kind === 'mechanic')
  // A route made later for another tree leaves this one as it was.
  const isFollowed =
    mine.route === id ||
    (only !== undefined &&
      mine.route !== undefined &&
      isSamePlan(ofTree(mine, only.id).plan, route?.plans[only.id]))
  const isNone = id === NO_ROUTE
  if (isDone && (route || isNone) && isOver && !isAtlasInDoubt(atlasId)) {
    const isLast = mine.route === (isNone ? '' : id)
    const isNow = isLast || isFollowed
    const name = route ? titleOf(route) : ''
    return (
      <ChangeLine
        icon="atlas"
        said={
          only
            ? t(isNow ? 'atlasTreeRouteDone' : 'atlasTreeRouteNotNow', { name, tree: nameOf(only) })
            : t(!isNow ? 'atlasRouteNotNow' : isNone ? 'atlasRouteNone' : 'atlasRouteDone', {
                name
              })
        }
        undo={isLast && canGoBack(mine) ? { words: t('docUndo'), press: goBack } : null}
      />
    )
  }
  if (!route || !isOver || isAtlasInDoubt(atlasId)) {
    return <p className="poe2-swap-past">{t('atlasRouteGone')}</p>
  }
  const changed = route.changed.flatMap((key) => trees.find((tree) => tree.id === key) ?? [])
  const parts = changed.map((tree) => {
    const { placed } = ofTree(mine, tree.id)
    const steps = planSteps(route.plans[tree.id] ?? null)
      .map(({ point }) => point)
      .filter((point) => !placed.includes(point) && tree.nodes[String(point)])
    return { tree, steps, isOut: !route.plans[tree.id] }
  })
  const start = parts.find(({ steps }) => steps.length > 0)
  const why = route.why ? textWithin(route.why, spoilers) : ''
  const open = (): void => showAtlas(start?.tree.id)
  return (
    <section
      className="poe2-swap route-offer"
      aria-label={only ? t('atlasTreeRouteCard', { name: nameOf(only) }) : t('atlasRouteCard')}
    >
      <header>
        <b>{titleOf(route)}</b>
      </header>
      {only ? <p>{t('atlasRouteOnly', { name: nameOf(only) })}</p> : null}
      {why ? <p>{why}</p> : null}
      <ul className="route-trees">
        {parts.map(({ tree, steps, isOut }) => (
          <li key={tree.id}>
            <span>{nameOf(tree)}</span>
            <b>
              {isOut ? t('atlasRouteOut') : t('atlasRoutePoints', { n: pointsUsed(tree, steps) })}
            </b>
          </li>
        ))}
      </ul>
      {start ? (
        <>
          <p className="route-start">{t('atlasRouteStart', { tree: nameOf(start.tree) })}</p>
          <ol className="route-steps" lang={start.tree.language}>
            {start.steps.slice(0, FIRST).map((point, order) => {
              const node = start.tree.nodes[String(point)]
              return node ? <li key={point}>{pointTitle(node, order + 1)}</li> : null
            })}
          </ol>
        </>
      ) : null}
      <p role="status">{t(isFollowed ? 'atlasRouteInUse' : 'atlasRouteKeeps')}</p>
      <div className="swap-buttons">
        {isFollowed ? (
          <>
            <button type="button" className="primary" onClick={open}>
              <Icon name="atlas" inherit />
              {t('atlasRouteSee')}
            </button>
            {mine.route === id && canGoBack(mine) ? (
              <button type="button" className="secondary" onClick={goBack}>
                <Icon name="undo" inherit />
                {t('atlasRouteBack')}
              </button>
            ) : null}
          </>
        ) : (
          <button
            type="button"
            className="primary"
            onClick={() => {
              putInUse(id)
              open()
            }}
          >
            <Icon name="accept" inherit />
            {t('atlasUseRoute')}
          </button>
        )}
      </div>
    </section>
  )
}
