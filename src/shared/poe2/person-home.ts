import { homedir } from 'node:os'

/**
 * Where the person installs programs, for finding them there. In the app `homedir()` is a folder of
 * its own, so nothing reads the person's; only this looks for a program outside it.
 */
export function programsHome(): string {
  return (process.env.POE2_OWN_HOUSE && process.env.USERPROFILE) || homedir()
}
