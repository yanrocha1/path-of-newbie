import { withoutPoint, type AtlasNode } from '../../../../../shared/poe2/atlas'
import { useText } from '../../i18n/use-text'
import { Icon } from '../../shell/Icon'
import { AtlasGate } from '../AtlasNextStep'
import { askedOnWay, changeAtlas, hasPointsFor } from '../atlas-progress'
import { wayBeside } from '../game-in-atlas'
import { useAtlasWords } from '../use-atlas-words'
import { choose, markWay, optionOf } from './mark-point'
import { PointChoice } from './PointChoice'
import type { MainAtlas } from './use-main-atlas'

type About = { atlas: MainAtlas; node: AtlasNode }

function PointButtons({ atlas, node }: About): React.JSX.Element | null {
  const { t } = useText()
  const { pointTitle } = useAtlasWords()
  const { tree, placed, held, passed, steps, options, isFollowing } = atlas
  if (placed.includes(node.id)) {
    const option = optionOf({}, steps, node.id)
    // Placed on the way to another, and nobody said with which option.
    return option && !Object.hasOwn(options, node.id) ? (
      <button type="button" className="primary" onClick={() => choose(tree, node.id, option)}>
        <Icon name="accept" inherit />
        {t('atlasOptionChosen')}
      </button>
    ) : (
      <button
        type="button"
        className="quiet"
        onClick={() => changeAtlas(tree.id, { placed: withoutPoint(tree, placed, node.id) })}
      >
        {t('atlasTakeOut')}
      </button>
    )
  }
  const way = wayBeside(tree, placed, held, node.id)
  if (!way || !hasPointsFor(tree, [...placed, ...way])) {
    return <p className="muted">{t(way ? 'atlasNoPoints' : 'atlasNoPath')}</p>
  }
  const asked = askedOnWay(way, steps, passed)
  if (asked) {
    const about = tree.nodes[String(asked.point)]
    return (
      <AtlasGate
        key={asked.point}
        question={asked.gate ?? ''}
        about={about && about.id !== node.id ? pointTitle(about) : undefined}
        onYes={() => changeAtlas(tree.id, { passed: [...passed, asked.point] })}
      />
    )
  }
  // The game marks it, so the button is only for when it did not.
  return (
    <button
      type="button"
      className={isFollowing ? 'secondary' : 'primary'}
      onClick={() => markWay(tree, way, steps)}
    >
      <Icon name="accept" inherit />
      {way.length === 1 ? t('atlasMark') : t('atlasMarkPath', { n: way.length })}
    </button>
  )
}

/** Where the point stands for the person, in a few words. */
function usePointPlace({ atlas, node }: About): string {
  const { t } = useText()
  const { tree, placed, held, next, numbers, total } = atlas
  if (placed.includes(node.id)) {
    return t('legendPlaced')
  }
  if (held.includes(node.id)) {
    return t('atlasTakenByOther')
  }
  const number = numbers.get(node.id)
  if (node.id === next?.id && number !== undefined) {
    return t('atlasPointOf', { n: number, total })
  }
  const way = wayBeside(tree, placed, held, node.id)?.length ?? 0
  return node.point === 'free'
    ? t('atlasFreePoint')
    : way > 1
      ? t('atlasAway', { n: way - 1 })
      : t('atlasWithinReach')
}

/** One point of the main tree: what it is, what to choose in it and how to mark it. */
export function PointCard(
  props: About & {
    isListed: boolean
    onList: (isListed: boolean) => void
    onClose?: (() => void) | undefined
  }
): React.JSX.Element {
  const { t } = useText()
  const { pointTitle } = useAtlasWords()
  const { atlas, node, onClose } = props
  const place = usePointPlace(props)
  const { tree, numbers, steps } = atlas
  const step = steps.find(({ point }) => point === node.id)
  const isNext = node.id === atlas.next?.id
  return (
    <section
      className={['point-card', isNext && 'is-next', node.options.length > 0 && 'has-choice']
        .filter(Boolean)
        .join(' ')}
      aria-live="polite"
    >
      <header>
        <small>{place}</small>
        {onClose ? (
          <button type="button" className="square" aria-label={t('close')} onClick={onClose}>
            <Icon name="close" size={14} inherit />
          </button>
        ) : null}
      </header>
      <h2 tabIndex={-1} lang={node.name ? tree.language : undefined}>
        {pointTitle(node, numbers.get(node.id))}
      </h2>
      <div className="main-words" key={node.id}>
        {/* Before what the point does: in a low window what comes after may be out of sight. */}
        <PointChoice atlas={atlas} node={node} isOpen={props.isListed} onOpen={props.onList} />
        <ul className="atlas-effects" lang={tree.language}>
          {node.stats.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        {node.hides ? (
          <p className="main-secret">
            <Icon name="locked" size={18} />
            {t(node.name ? 'atlasSecretPart' : 'atlasSecret')}
          </p>
        ) : null}
        {node.requires === undefined ? null : (
          <p>
            <b>{t('atlasRequires')}</b> {node.requires || t('atlasRequiresHidden')}
          </p>
        )}
        {/* The choice says its own reason. */}
        {node.options.length === 0 && (step?.onTheWay || step?.reason) ? (
          <p>{step.onTheWay ? t('atlasIsOnTheWay') : step.reason}</p>
        ) : null}
        {isNext && atlas.isFollowing ? <p className="muted">{t('atlasMarksItself')}</p> : null}
      </div>
      <div className="buttons">
        <PointButtons atlas={atlas} node={node} />
        {isNext && atlas.later ? (
          <button
            type="button"
            className="quiet"
            onClick={() => changeAtlas(tree.id, { plan: atlas.later })}
          >
            {t('atlasCannotYet')}
          </button>
        ) : null}
      </div>
    </section>
  )
}
