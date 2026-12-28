import { useShownGems, type NamedGem } from '../build/shown-pieces'
import { useTipPiece } from '../game-tip/use-tip-anchor'
import { useGemOrder } from '../gem-order/gem-order-now'
import { useText } from '../i18n/use-text'
import { GemStone } from '../shell/GemStone'

/** As many as fit in one row; all of them, with the order to raise them, are further down. */
const SHOWN = 3
const MOST_SUPPORTS = 5

function Named({ gem, support }: { gem: NamedGem; support?: boolean }): React.JSX.Element {
  return (
    <span className="bd-gem" {...useTipPiece(gem.tip)}>
      <GemStone name={gem.english} image={gem.image} support={support} />
      <span>{gem.name}</span>
    </span>
  )
}

/** The main skills at a glance, the first to raise first. */
export function BuildSkills(): React.JSX.Element | null {
  const { t } = useText()
  const gems = useShownGems()
  const order = useGemOrder()?.order.skills ?? []
  const byId = new Map(gems.map((gem) => [gem.id, gem]))
  const inOrder = order.flatMap(({ id }) => byId.get(id) ?? [])
  const shown = (inOrder.length > 0 ? inOrder : gems).slice(0, SHOWN)
  if (shown.length === 0) {
    return null
  }
  return (
    <section className="bd-skills">
      <header>
        <h2>{t('buildSkills')}</h2>
        {gems.length > SHOWN ? (
          <button
            type="button"
            onClick={() =>
              document
                .querySelector('.build .gems')
                ?.scrollIntoView({ block: 'start', behavior: 'smooth' })
            }
          >
            {t('buildAllSkills', { n: gems.length })}
          </button>
        ) : null}
      </header>
      <ul>
        {shown.map((gem) => (
          <li key={gem.id}>
            <Named gem={gem} />
            <ul>
              {gem.supports.slice(0, MOST_SUPPORTS).map((support) => (
                <li key={support.english}>
                  <Named gem={support} support />
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  )
}
