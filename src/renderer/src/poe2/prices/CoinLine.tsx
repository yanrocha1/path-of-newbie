import { OneLine } from './OneLine'
import type { OtherCoins } from './price-words'

/** The other two coins, always in one line: where the ranges do not fit, each is said as one number.
 *  Give it `coins.full` as its key. */
export const CoinLine = ({
  coins,
  children
}: {
  coins: OtherCoins
  children?: React.ReactNode
}): React.JSX.Element => (
  <OneLine className="value-coins" full={coins.full} short={coins.short}>
    {children}
  </OneLine>
)
