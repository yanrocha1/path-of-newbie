import type { AtlasNode } from '../../../../../shared/poe2/atlas'
import { useText } from '../../i18n/use-text'
import { Button } from '../../system/Button'
import { saysTheSame } from '../../system/says-the-same'
import { choose, optionOf, reasonsOf } from './mark-point'
import type { MainAtlas } from './use-main-atlas'

/** A longer list shows only the one to take, and the others a click away. */
const IN_SIGHT = 4

type About = { atlas: MainAtlas; node: AtlasNode }

function choiceOf({ atlas, node }: About) {
  const { steps, options, placed } = atlas
  const step = steps.find(({ point }) => point === node.id)
  const wanted = optionOf(options, steps, node.id)
  const at = node.options.findIndex(({ id }) => id === wanted)
  const asked = node.options.findIndex(({ id }) => id === step?.option)
  return {
    step,
    /** The places, from 0 or -1, of the one the person has or will have and of the route's. */
    at,
    asked,
    isOther: at !== -1 && asked !== -1 && asked !== at,
    isSaid: placed.includes(node.id) && Object.hasOwn(options, node.id)
  }
}

/** Which option to take, in three words; null for a point without them. */
export function useChoiceTitle(about: About): string | null {
  const { t } = useText()
  if (about.node.options.length === 0) {
    return null
  }
  const { step, at, isOther, isSaid } = choiceOf(about)
  return at === -1
    ? t(step?.reason ? 'atlasChooseOne' : 'atlasOptionsPlaced')
    : t(isSaid ? 'atlasChose' : isOther ? 'atlasYourChoice' : 'atlasChooseNumber', { n: at + 1 })
}

/** The options of a point, with the one to take in ember. The number is its place in the game's own
 *  list, and a click says that the person takes that one. */
export function PointChoice(
  props: About & {
    /** All of a long list is in sight. */
    isOpen: boolean
    onOpen: (isOpen: boolean) => void
    title: string | null
  }
): React.JSX.Element | null {
  const { t } = useText()
  const { atlas, node, isOpen, onOpen, title } = props
  const { tree } = atlas
  if (node.options.length === 0) {
    return null
  }
  const { step, at, asked, isOther } = choiceOf(props)
  const { why, strong } = step ? reasonsOf(step) : { why: null }
  const places = node.options.map((_, index) => index)
  const isLong = places.length > IN_SIGHT
  const isFolded = isLong && at !== -1 && !isOpen
  const shown = isFolded
    ? [at]
    : isLong && asked !== -1
      ? // The recommended one first, or a long list would hide it.
        [asked, ...places.filter((index) => index !== asked)]
      : places
  const reasonOf = (index: number): string | null =>
    index === asked
      ? why
      : strong?.pick === index + 1
        ? `${t('atlasIfStrong')} ${strong.why}`
        : null
  return (
    <div className="main-choice">
      {title || (isLong && at !== -1) ? (
        <div className="main-choice-head">
          {title ? <h3>{title}</h3> : null}
          {isLong && at !== -1 ? (
            <Button kind="word" aria-expanded={isOpen} onClick={() => onOpen(!isOpen)}>
              {t(isOpen ? 'atlasHideOthers' : 'atlasSeeOthers')}
            </Button>
          ) : null}
        </div>
      ) : null}
      {step?.option && asked === -1 ? <p className="mr-quiet">{t('atlasOptionGone')}</p> : null}
      {at === -1 && why ? <p className="mr-quiet">{why}</p> : null}
      <ol className="po-options main-options" aria-label={t('atlasOptions')}>
        {shown.map((index) => {
          const option = node.options[index]!
          const own = reasonOf(index)
          const reason = own && saysTheSame(own, [option.name, ...option.stats]) ? null : own
          return (
            <li key={option.id} aria-current={index === at || undefined}>
              <button
                type="button"
                aria-pressed={index === at}
                onClick={() => {
                  choose(tree, node.id, option.id)
                  onOpen(false)
                }}
              >
                <b>{index + 1}</b>
                <span>
                  <span lang={option.name ? tree.textLanguage : undefined}>
                    {option.name || t('atlasOptionInGame', { n: index + 1 })}
                  </span>
                  {option.stats.map((line) => (
                    <small key={line} lang={tree.textLanguage}>
                      {line}
                    </small>
                  ))}
                  {option.hides || !option.name ? <small>{t('atlasOptionSecret')}</small> : null}
                  {reason ? <small>{reason}</small> : null}
                </span>
              </button>
            </li>
          )
        })}
      </ol>
      {isOther ? <p className="mr-quiet">{t('atlasRouteAsks', { n: asked + 1 })}</p> : null}
      {isFolded && strong && strong.pick !== at + 1 ? (
        <p className="mr-quiet main-strong">
          {t('atlasStrong', { n: strong.pick })} {strong.why}
        </p>
      ) : null}
    </div>
  )
}
