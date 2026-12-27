import type { GearOf } from '../../../../shared/poe2/windows/playing-gear'
import type { StatId } from '../../../../shared/poe2/highlight-targets'
import { useText } from '../i18n/use-text'
import { LivingIcon } from '../shell/LivingIcon'
import { useNumbersOf } from './numbers-of'
import { StatValue } from './screen-parts'
import { NumbersTitle } from './Vitals'

const SHOWN = [
  'life',
  'shield',
  'fire',
  'cold',
  'lightning',
  'chaos'
] as const satisfies readonly StatId[]

/** Life, shield and resistances in one line under a board, of whoever the board is. */
export function NumbersLine({ whose }: { whose: GearOf }): React.JSX.Element {
  const { t } = useText()
  const numbers = useNumbersOf(whose)
  const { character } = numbers
  const shown = character?.withoutItems ? SHOWN.slice(0, 2) : SHOWN
  return (
    <div className="numbers-line">
      <NumbersTitle whose={whose} numbers={numbers} />
      {character ? (
        <dl>
          {shown.map((stat) => (
            <div key={stat}>
              <dt>
                <LivingIcon name={stat} size={18} />
                {t(stat === 'shield' ? 'shieldShort' : stat)}
              </dt>
              <dd>
                <StatValue stat={stat} of={character} />
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
    </div>
  )
}
