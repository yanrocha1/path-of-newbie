import { useState } from 'react'
import type { AtlasNode } from '../../../../../shared/poe2/atlas'
import { useText } from '../../i18n/use-text'
import { choose, optionOf, reasonsOf } from './mark-point'
import type { MainAtlas } from './use-main-atlas'

/** Which option of a point to take, and the others a click away. The number is its place in the
 *  game's own list. */
export function PointChoice(props: {
  atlas: MainAtlas
  node: AtlasNode
}): React.JSX.Element | null {
  const { t } = useText()
  const { atlas, node } = props
  const { tree, steps, options, placed } = atlas
  const [isOpen, setOpen] = useState(false)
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
            onClick={() => setOpen(!isOpen)}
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
                    setOpen(false)
                  }}
                >
                  <b>{index + 1}</b>
                  <span>
                    {index === asked ? <small>{t('atlasRecommended')}</small> : null}
                    <span lang={langOf(index)}>{words(index)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </>
      ) : (
        <>
          <p lang={langOf(at)}>{words(at)}</p>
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
