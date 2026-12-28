import { useState } from 'react'
import {
  optionsApart,
  textWithin,
  writePlanText,
  type AtlasNode,
  type AtlasPackage,
  type AtlasPlan,
  type AtlasShownPart,
  type AtlasTree
} from '../../../../shared/poe2/atlas'
import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { RuledTitle } from '../screens/Panel'
import { useDialog } from '../shell/dialog'
import { Icon } from '../shell/Icon'
import { RECOMMENDED_VERSION } from '../../../../shared/poe2/atlas-tools/recommended-order'
import { isRecommended, useRecommended } from './atlas-recommended'
import { followRecommended } from './atlas-routes'
import { AtlasNextStep, AtlasPartHead } from './AtlasNextStep'
import { AtlasPlanImport } from './AtlasPlanImport'
import { changeAtlas, undoAtlas, useTreeProgress, type AtlasProgress } from './atlas-progress'
import { pointsLeft } from './route-points'
import { useHeldByOther } from './game-in-atlas'
import { useAtlasWords } from './use-atlas-words'

/** The next step and the ones listed after it, which the map lights up. */
export const NEXT_COUNT = 3

function LaterList(props: {
  tree: AtlasTree
  numbers: ReadonlyMap<number, number>
  later: readonly number[]
  onOpen: (id: number) => void
}): React.JSX.Element {
  const { pointTitle, effectLines } = useAtlasWords()
  const later = props.later
    .map((id) => props.tree.nodes[String(id)])
    .filter((node): node is AtlasNode => node !== undefined)
  return (
    <ol className="atlas-next">
      {later.map((node) => {
        const number = props.numbers.get(node.id)
        return (
          <li key={node.id}>
            <button type="button" onClick={() => props.onOpen(node.id)}>
              <b>{number}</b>
              <span lang={node.name ? props.tree.language : undefined}>
                {pointTitle(node, number)}
                <small>{effectLines(node).join(' · ')}</small>
              </span>
            </button>
          </li>
        )
      })}
    </ol>
  )
}

/** The route goes on, but the person must know they chose something else than it asks for. */
function OptionsApart(props: {
  tree: AtlasTree
  progress: AtlasProgress
  parts: readonly AtlasShownPart[]
  numbers: ReadonlyMap<number, number>
  onOpen: (id: number) => void
}): React.JSX.Element | null {
  const { t } = useText()
  const { pointTitle } = useAtlasWords()
  const { tree, progress, parts } = props
  const steps = parts.flatMap((part) => part.steps)
  const apart = optionsApart(tree, steps, progress)
  if (apart.length === 0) {
    return null
  }
  const optionName = (node: AtlasNode, id: string): string => {
    const at = node.options.findIndex((option) => option.id === id)
    return node.options[at]?.name || t('atlasOption', { n: at + 1 })
  }
  return (
    <section aria-label={t('atlasOptionApart')}>
      <p className="atlas-warning">
        <b>{t('atlasOptionApart')}</b>
      </p>
      <div className="named-points">
        {apart.map(({ point, asked, chosen }) => {
          const node = tree.nodes[String(point)]
          return node ? (
            <button key={point} type="button" onClick={() => props.onOpen(point)}>
              {t('atlasOptionApartLine', {
                point: pointTitle(node, props.numbers.get(point)),
                asked: optionName(node, asked),
                chosen: optionName(node, chosen)
              })}
            </button>
          ) : null
        })}
      </div>
    </section>
  )
}

/** The routes the file brings, as their author made them: nobody is told they fit their build. */
function ReadyRoutes({ tree, atlas }: { tree: AtlasTree; atlas: AtlasPackage }) {
  const { t } = useText()
  const { planTitle } = useAtlasWords()
  const routes = atlas.routes.filter((route) => route.tree === tree.id)
  if (routes.length === 0) {
    return null
  }
  return (
    <>
      <RuledTitle>{t('atlasReadyRoutes')}</RuledTitle>
      <p className="muted">{t('atlasReadyNote')}</p>
      <div className="named-points">
        {routes.map(({ id, name, parts }) => (
          <button
            key={id}
            type="button"
            onClick={() =>
              changeAtlas(tree.id, {
                plan: { tree: tree.id, name, origin: 'package', parts },
                passed: []
              })
            }
          >
            {planTitle({ name, origin: 'package' })}
          </button>
        ))}
      </div>
    </>
  )
}

/** The plan the person follows: its next step, and what can be done with it. */
export function AtlasPlanPanel(props: {
  tree: AtlasTree
  atlas: AtlasPackage
  progress: AtlasProgress
  parts: readonly AtlasShownPart[]
  steps: readonly number[]
  numbers: ReadonlyMap<number, number>
  left: readonly number[]
  onOpen: (id: number) => void
  onDraft: () => void
  onBuild: () => void
}): React.JSX.Element {
  const { t } = useText()
  const { open, close } = useDialog()
  const { planTitle } = useAtlasWords()
  const spoilers = usePoe2Preferences((state) => state.spoilers)
  const canUndo = useTreeProgress(props.tree.id).past.length > 0
  const [copied, setCopied] = useState<AtlasPlan | null>(null)
  const { tree, atlas, progress, parts, steps, numbers, left } = props
  const held = useHeldByOther(tree.id)
  const { plan } = progress
  const first = left[0] === undefined ? undefined : tree.nodes[String(left[0])]
  const partIndex = parts.findIndex((one) => one.steps.some(({ point }) => point === first?.id))
  const part = parts[partIndex]
  const toPlace = pointsLeft(tree, steps, [...progress.placed, ...held])
  const isMain = tree.kind === 'main'
  const isReady = plan !== null && isRecommended(plan)
  const recommended = useRecommended()
  const hasSegments = atlas.segments.some((segment) => segment.tree === tree.id)
  const copy = async (shown: AtlasPlan): Promise<void> => {
    try {
      const text = writePlanText(tree, textWithin(shown.name, spoilers), parts, progress)
      await window.api.ui.writeClipboardText(text)
      setCopied(shown)
    } catch (error) {
      console.error('[poe2] the plan was not copied', error)
    }
  }
  return (
    <>
      <RuledTitle>{t(plan && !first ? 'atlasDone' : 'atlasNextStep')}</RuledTitle>
      {plan ? (
        <p className="muted" role="status">
          {planTitle(plan)}
          {toPlace > 0
            ? ` · ${t(toPlace === 1 ? 'atlasPointsLeftOne' : 'atlasPointsLeft', { n: toPlace })}`
            : null}
        </p>
      ) : (
        <p className="muted">{t(hasSegments ? 'atlasNoPlanBuild' : 'atlasNoPlan')}</p>
      )}
      {isMain && isReady ? (
        <div className="atlas-recommended">
          <p>{t('atlasFillAll')}</p>
          <small>{t('atlasFromGuides', { version: RECOMMENDED_VERSION })}</small>
        </div>
      ) : isMain && recommended ? (
        <button type="button" className="secondary" onClick={() => followRecommended(tree.id)}>
          {t('atlasUseRecommended')}
        </button>
      ) : null}
      <OptionsApart
        tree={tree}
        progress={progress}
        parts={parts}
        numbers={numbers}
        onOpen={props.onOpen}
      />
      {first && part ? (
        <>
          <AtlasPartHead part={part} index={partIndex} count={parts.length} />
          <AtlasNextStep
            // Another step starts with its own question.
            key={first.id}
            tree={tree}
            progress={progress}
            part={part}
            steps={parts.flatMap((one) => one.steps)}
            node={first}
            number={numbers.get(first.id)}
            onOpen={() => props.onOpen(first.id)}
          />
          <LaterList
            tree={tree}
            numbers={numbers}
            later={left.slice(1, NEXT_COUNT)}
            onOpen={props.onOpen}
          />
        </>
      ) : null}
      <div className="buttons">
        {hasSegments ? (
          <button type="button" className={plan ? 'secondary' : 'primary'} onClick={props.onBuild}>
            {t('atlasFromBuild')}
          </button>
        ) : null}
        {canUndo ? (
          <button type="button" className="secondary" onClick={() => undoAtlas(tree.id)}>
            <Icon name="undo" />
            {t('undo')}
          </button>
        ) : null}
      </div>
      <div className="atlas-actions">
        <button type="button" className="quiet" onClick={props.onDraft}>
          {t(plan ? 'atlasEditPlan' : 'atlasBuildPlan')}
        </button>
        <button
          type="button"
          className="quiet"
          onClick={() =>
            open({
              title: t('atlasImport'),
              body: <AtlasPlanImport tree={tree} onDone={close} />
            })
          }
        >
          {t('atlasImport')}
        </button>
        {plan ? (
          <>
            <button type="button" className="quiet" onClick={() => void copy(plan)}>
              {t('atlasCopyPlan')}
            </button>
            <button
              type="button"
              className="quiet"
              onClick={() => changeAtlas(tree.id, { plan: null, passed: [] })}
            >
              {t('atlasRemovePlan')}
            </button>
          </>
        ) : null}
      </div>
      <p role="status" className="muted">
        {plan && copied === plan ? t('atlasCopied') : null}
      </p>
      {plan?.origin === 'package' ? null : <ReadyRoutes tree={tree} atlas={atlas} />}
    </>
  )
}
