import { useShownGems, type NamedGem } from '../build/shown-pieces'
import { useTipPiece } from '../game-tip/use-tip-anchor'
import { useGemOrder } from '../gem-order/gem-order-now'
import { useText } from '../i18n/use-text'
import { GemStone } from '../shell/GemStone'
import { Gem, Skill, Skills } from '../system/Skills'

/** As many as fit in one row; all of them, with the order to raise them, are further down. */
const SHOWN = 3
const MOST_SUPPORTS = 5

function Named({ gem, support }: { gem: NamedGem; support?: boolean }): React.JSX.Element {
  return (
    <Gem
      name={gem.name}
      tip={useTipPiece(gem.tip)}
      picture={<GemStone name={gem.english} image={gem.image} support={support} />}
    />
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
      <Skills label={t('buildSkills')}>
        {shown.map((gem) => (
          <Skill
            key={gem.id}
            supports={gem.supports.slice(0, MOST_SUPPORTS).map((support) => ({
              key: support.english,
              gem: <Named gem={support} support />
            }))}
          >
            <Named gem={gem} />
          </Skill>
        ))}
      </Skills>
    </section>
  )
}
