import type { OauthLoopbackOutcome } from '../../shared/oauth-loopback-ipc'
import { translateMain } from '../i18n/main-i18n'
import { POE2_APP_IDENTITY } from '../../shared/poe2/app-identity'
import { orcaCallbackOutcome } from '../orca-profiles/cloud-auth/profile-cloud-callback-page'

export const oauthLoopbackOutcomeHtml = ({ ok, heading, line }: OauthLoopbackOutcome): string =>
  orcaCallbackOutcome({
    ok,
    heading:
      heading ??
      (ok
        ? translateMain('bots.toolApp.signedIn', 'Signed in')
        : translateMain('auth.callback.couldNotSignIn', 'Couldn’t sign in')),
    line:
      // poe2: show our app display name in browser OAuth callback pages.
      line ??
      (ok
        ? translateMain(
            'auth.callback.closeTabReturnOrca',
            `You can close this tab and return to ${POE2_APP_IDENTITY.displayName}.`
          )
        : translateMain(
            'auth.callback.returnAndTryAgain',
            `Return to ${POE2_APP_IDENTITY.displayName} and try again.`
          ))
  })

export const oauthLoopbackHoldPendingHtml = (): string =>
  orcaCallbackOutcome({
    ok: null,
    heading: translateMain(
      'auth.callback.finishingInOrca',
      `Finishing in ${POE2_APP_IDENTITY.displayName}`
    ),
    line: translateMain(
      'auth.callback.checkInOrca',
      `Return to ${POE2_APP_IDENTITY.displayName} to check whether sign-in completed.`
    )
  })

export const oauthLoopbackStrayMessage = (): string =>
  translateMain(
    'auth.callback.nothingToFinish',
    `Nothing to finish here. Return to ${POE2_APP_IDENTITY.displayName}.`
  )
