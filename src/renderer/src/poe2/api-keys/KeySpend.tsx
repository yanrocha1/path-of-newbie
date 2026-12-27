import { useEffect, useState } from 'react'
import { Coins } from 'lucide-react'
import type { KeySpendTold } from '../../../../shared/poe2/api-keys/api-keys'
import { useText } from '../i18n/use-text'

/** What OpenCode says this conversation used. What it does not say is not guessed. */
export function KeySpend(props: {
  sessionId: string | null
  answering: boolean
}): React.JSX.Element {
  const { t, n } = useText()
  const { sessionId, answering } = props
  const [told, setTold] = useState<{ of: string; spend: KeySpendTold | null } | null>(null)
  useEffect(() => {
    if (!sessionId) {
      return
    }
    let isGone = false
    const read = (): void => {
      window.api.poe2ApiKeys.spend(sessionId).then(
        (spend) => isGone || setTold({ of: sessionId, spend }),
        () => {}
      )
    }
    read()
    const timer = answering ? setInterval(read, 3_000) : undefined
    return () => {
      isGone = true
      clearInterval(timer)
    }
  }, [answering, sessionId])
  const spend = told && told.of === sessionId ? told.spend : null
  const tokens = spend ? t('keyTokens', { n: n(spend.tokens) }) : t('keyTokensNone')
  const cost = spend?.dollars == null ? t('keyCostNone') : t('keyCost', { n: n(spend.dollars, 4) })
  return (
    <span
      className="compose-limits"
      title={`${t('keySpend')}: ${tokens} · ${cost}. ${t('keySpendSays')}`}
    >
      <Coins className="size-3.5" aria-hidden />
      {cost} · {tokens}
    </span>
  )
}
