import type { AtlasNode, AtlasOption } from '../../../../../shared/poe2/atlas'
import { useText } from '../../i18n/use-text'
import { choose, optionOf, reasonsOf } from './mark-point'
import type { MainAtlas } from './use-main-atlas'

/** The rest of what an option does, and that some of it is hidden. */
function OptionEffects(props: { option: AtlasOption | undefined; language: string }) {
  const { t } = useText()
  const { option, language } = props
  return (
    <>
      {option?.stats.map((line) => (
        <span key={line} className="main-effect" lang={language}>
          {line}
        </span>
      ))}
      {option && (option.hides || !option.name) ? (
        <span className="main-effect">{t('atlasOptionSecret')}</span>
      ) : null}
    </>
  )
}

/** Which option of a point to take, and the others a click away. The number is its place in the
 *  game's own list. */
export function PointChoice(props: {
  atlas: MainAtlas
  node: AtlasNode
  /** The others are in sight. */
  isOpen: boolean
  onOpen: (isOpen: boolean) => void
}): React.JSX.Element | null {
  const { t } = useText()
  const { atlas, node, isOpen, onOpen } = props
  const { tree, steps, options, placed } = atlas
  if (node.options.length === 0) {
    return null
  }
  const step = steps.find(({ point }) => point === node.id)
  const { why, strong } = step ? reasonsOf(step) : { why: null }
  const wanted = optionOf(options, steps, node.id)
  const at = node.options.findIndex(({ id }) => id === wanted)
  const asked = node.options.findIndex(({ id }) => id === step?.option)
  const isOther = at !== -1 && asked !== -1 && asked !== at
  const isSaid = placed.includes(node.id) && Object.hasOwn(options, node.id)
  const words = (index: number): string =>
    node.options[index]?.name || t('atlasOptionInGame', { n: index + 1 })
  const langOf = (index: number): string | undefined =>
    node.options[index]?.name ? tree.language : undefined
  const places = node.options.map((_, index) => index)
  // The recommended one first, or a long list would hide it.
  const listed = asked === -1 ? places : [asked, ...places.filter((index) => index !== asked)]
  return (
    <div className="main-choice">
      <div className="main-choice-head">
        <strong>
          {at === -1
            ? t(step?.reason ? 'atlasChooseOne' : 'atlasOptionsPlaced')
            : t(isSaid ? 'atlasChose' : isOther ? 'atlasYourChoice' : 'atlasChooseNumber', {
                n: at + 1
              })}
        </strong>
        {at === -1 ? null : (
          <button
            type="button"
            className="quiet"
            aria-expanded={isOpen}
            onClick={() => onOpen(!isOpen)}
          >
            {t(
              isOpen
                ? 'atlasHideOthers'
                : node.options.length === 2
                  ? 'atlasSeeOther'
                  : 'atlasSeeOthers'
            )}
          </button>
        )}
      </div>
      {step?.option && asked === -1 ? <p className="muted">{t('atlasOptionGone')}</p> : null}
      {isOpen || at === -1 ? (
        <>
          {at === -1 && why ? <p className="muted">{why}</p> : null}
          <ol className="main-options">
            {listed.map((index) => (
              <li key={index} className={index === asked ? 'is-asked' : undefined}>
                <button
                  type="button"
                  aria-pressed={index === at}
                  onClick={() => {
                    choose(tree, node.id, node.options[index]!.id)
                    onOpen(false)
                  }}
                >
                  <b>{index + 1}</b>
                  <span>
                    {index === asked ? <small>{t('atlasRecommended')}</small> : null}
                    <span lang={langOf(index)}>{words(index)}</span>
                    <OptionEffects option={node.options[index]} language={tree.language} />
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </>
      ) : (
        <>
          <p>
            <span lang={langOf(at)}>{words(at)}</span>
            <OptionEffects option={node.options[at]} language={tree.language} />
          </p>
          {isOther ? (
            <p className="muted">{t('atlasRouteAsks', { n: asked + 1 })}</p>
          ) : why ? (
            <p className="muted">{why}</p>
          ) : null}
          {strong && strong.pick !== at + 1 ? (
            <p className="muted main-strong">
              <b>{t('atlasStrong', { n: strong.pick })}</b> {strong.why}
            </p>
          ) : null}
        </>
      )}
    </div>
  )
}
