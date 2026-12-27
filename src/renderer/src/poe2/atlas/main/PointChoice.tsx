import { useState } from 'react'
import type { AtlasNode } from '../../../../../shared/poe2/atlas'
import { useText } from '../../i18n/use-text'
import { choose, optionOf } from './mark-point'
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
  const wanted = optionOf(options, steps, node.id)
  const at = node.options.findIndex(({ id }) => id === wanted)
  const option = node.options[at]
  const asked = node.options.findIndex(({ id }) => id === step?.option)
  const isOther = option !== undefined && asked !== -1 && asked !== at
  const isPlaced = placed.includes(node.id)
  const words = (index: number): string => node.options[index]?.name || t('atlasHiddenName')
  const isListed = isOpen || !option
  return (
    <div className="main-choice">
      <div className="main-choice-head">
        <strong>
          {option
            ? t(isPlaced ? 'atlasChose' : isOther ? 'atlasYourChoice' : 'atlasChooseNumber', {
                n: at + 1
              })
            : t('atlasOptionsPlaced')}
        </strong>
        {option ? (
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
        ) : null}
      </div>
      {isListed ? (
        <ol className="main-options">
          {node.options.map(({ id, name }, index) => (
            <li key={id}>
              <button
                type="button"
                aria-pressed={index === at}
                onClick={() => {
                  choose(tree, node.id, id)
                  setOpen(false)
                }}
              >
                <b>{index + 1}</b>
                <span lang={name ? tree.language : undefined}>{words(index)}</span>
              </button>
            </li>
          ))}
        </ol>
      ) : (
        <>
          <p lang={option.name ? tree.language : undefined}>{words(at)}</p>
          {isOther ? (
            <p className="muted">{t('atlasRouteAsks', { n: asked + 1 })}</p>
          ) : step?.reason ? (
            <p className="muted">{step.reason}</p>
          ) : null}
        </>
      )}
    </div>
  )
}
