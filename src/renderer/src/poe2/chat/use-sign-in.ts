import { useEffect, useState } from 'react'
import type { Poe2SignIn, Poe2SignInProvider } from '../../../../shared/poe2/sign-in'

/** This AI's sign-in whose page is open in the browser, or null. The address stays in the main process. */
export function useSignIn(provider: Poe2SignInProvider): Poe2SignIn | null {
  const [signIn, setSignIn] = useState<Poe2SignIn | null>(null)
  useEffect(() => {
    let told = false
    const stop = window.api.poe2SignIn.onChanged((whose, next) => {
      if (whose !== provider) {
        return
      }
      told = true
      setSignIn(next)
    })
    void window.api.poe2SignIn.current(provider).then((now) => {
      if (!told) {
        setSignIn(now)
      }
    })
    return stop
  }, [provider])
  return signIn
}
