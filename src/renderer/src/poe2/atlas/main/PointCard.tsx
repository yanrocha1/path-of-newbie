import { pathTo, withoutPoint, type AtlasNode } from '../../../../../shared/poe2/atlas'
import { useText } from '../../i18n/use-text'
import { PointArt } from '../../map-room/PointArt'
import { Icon } from '../../shell/Icon'
import { Button } from '../../system/Button'
import { PointHead } from '../../system/PointColumn'
import { saysTheSame } from '../../system/says-the-same'
import { AtlasGate } from '../AtlasNextStep'
import { askedOnWay, changeAtlas, hasPointsFor } from '../atlas-progress'
import { useAtlasWords } from '../use-atlas-words'
import { choose, markWay, optionOf } from './mark-point'
import { PointChoice, useChoiceTitle } from './PointChoice'
import type { MainAtlas } from './use-main-atlas'

type About = { atlas: MainAtlas; node: AtlasNode }

function PointButtons({ atlas, node }: About): React.JSX.Element | null {
  const { t } = useText()
  const { pointTitle } = useAtlasWords()
  const { tree, placed, passed, steps, options, isFollowing } = atlas
  if (placed.includes(node.id)) {
    const option = optionOf({}, steps, node.id)
    // Placed on the way to another, and nobody said with which option.
    return option && !Object.hasOwn(options, node.id) ? (
      <Button symbol="accept" onClick={() => choose(tree, node.id, option)}>
        {t('atlasOptionChosen')}
      </Button>
    ) : (
      <Button onClick={() => changeAtlas(tree.id, { placed: withoutPoint(tree, placed, node.id) })}>
        {t('atlasTakeOut')}
      </Button>
    )
  }
  const way = pathTo(tree, placed, node.id)
  if (!way || !hasPointsFor(tree, [...placed, ...way])) {
    return <p className="mr-quiet">{t(way ? 'atlasNoPoints' : 'atlasNoPath')}</p>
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
  const isNext = node.id === atlas.next?.id
  // The game marks it by itself: for when it did not, the button is among the rest.
  return isNext && isFollowing ? null : (
    <Button
      // The option to take is the ember of the screen.
      kind={isNext && node.options.length === 0 ? 'main' : 'plain'}
      symbol="accept"
      onClick={() => markWay(tree, way, steps)}
    >
      {way.length === 1 ? t('atlasMark') : t('atlasMarkPath', { n: way.length })}
    </Button>
  )
}

/** Where the point stands for the person, in a few words. */
function usePointPlace({ atlas, node }: About): string {
  const { t } = useText()
  const { tree, placed, next } = atlas
  if (placed.includes(node.id)) {
    return t('legendPlaced')
  }
  if (node.point === 'free') {
    return t('atlasFreePoint')
  }
  if (node.id === next?.id) {
    return node.options.length > 0
      ? t('atlasHasOptions', { n: node.options.length })
      : t('liveNext')
  }
  const way = pathTo(tree, placed, node.id)?.length ?? 0
  return way > 1 ? t('atlasAway', { n: way - 1 }) : t('atlasWithinReach')
}

/** One point of the tree: what it is, what to choose in it and how to mark it. */
export function PointCard(
  props: About & {
    isListed: boolean
    onList: (isListed: boolean) => void
    /** Another point is the next one. */
    onBack?: (() => void) | undefined
  }
): React.JSX.Element {
  const { t } = useText()
  const { pointTitle } = useAtlasWords()
  const { atlas, node, onBack } = props
  const place = usePointPlace(props)
  const choice = useChoiceTitle(props)
  const { tree, numbers, steps, isFollowing } = atlas
  const step = steps.find(({ point }) => point === node.id)
  const isNext = node.id === atlas.next?.id
  const reason = step?.reason && !saysTheSame(step.reason, node.stats) ? step.reason : null
  // The name of the next one is over the map already.
  const isChoice = isNext && choice !== null
  // Its options say more than its effect, so it comes after them.
  const gives =
    node.stats.length > 0 ? (
      <ul className={isChoice ? 'mr-gives mr-quiet' : 'mr-gives'} lang={tree.textLanguage}>
        {node.stats.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    ) : null
  return (
    <section
      className="mr-part point-card"
      data-next={isNext || undefined}
      tabIndex={-1}
      aria-live="polite"
    >
      <div lang={node.name && !isChoice ? tree.language : undefined}>
        <PointHead
          picture={<PointArt big icon={node.icon && `atlas/${node.icon}`} />}
          shape={node.point === 'choice' ? 'six' : 'round'}
          above={place}
          title={isChoice ? choice : pointTitle(node, numbers.get(node.id))}
          next={isNext}
        />
      </div>
      {isChoice ? null : gives}
      <PointChoice
        atlas={atlas}
        node={node}
        isOpen={props.isListed}
        onOpen={props.onList}
        title={isChoice ? null : choice}
      />
      {node.hides ? (
        <p className="mr-said">
          <Icon name="locked" size={18} inherit />
          {t(node.name ? 'atlasSecretPart' : 'atlasSecret')}
        </p>
      ) : null}
      {/* The choice says its own reason. */}
      {node.options.length === 0 && (step?.onTheWay || reason) ? (
        <p>{step?.onTheWay ? t('atlasIsOnTheWay') : reason}</p>
      ) : null}
      {node.point === 'choice' && !isNext ? (
        <p className="mr-quiet">{t('atlasChangesFree')}</p>
      ) : null}
      {isNext && isFollowing ? (
        <p className="mr-said">
          <Icon name="accept" size={20} inherit />
          {t('atlasMarksItself')}
        </p>
      ) : null}
      {isChoice ? gives : null}
      {node.level === undefined ? null : (
        <p className="mr-quiet">{t('atlasLevel', { n: node.level })}</p>
      )}
      {node.requires === undefined ? null : (
        <p className="mr-quiet">
          {t('atlasRequires')}{' '}
          {node.requires ? (
            <span lang={tree.textLanguage}>{node.requires}</span>
          ) : (
            t('atlasRequiresHidden')
          )}
          {node.requiresMore ? ` ${t('atlasRequiresMore')}` : null}
        </p>
      )}
      <div className="mr-line">
        <PointButtons atlas={atlas} node={node} />
        {isNext && atlas.later && !isFollowing ? (
          <Button kind="word" onClick={() => changeAtlas(tree.id, { plan: atlas.later })}>
            {t('atlasCannotYet')}
          </Button>
        ) : null}
        {onBack ? (
          <Button kind="word" onClick={onBack}>
            {t(atlas.next ? 'treeBackToNext' : 'close')}
          </Button>
        ) : null}
      </div>
    </section>
  )
}
