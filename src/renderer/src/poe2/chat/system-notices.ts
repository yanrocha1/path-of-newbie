import { COMPANION_WORKSPACE_ID } from './companion-workspace'

export { withoutMarks } from '../../../../shared/poe2/read-marks'

/** What the AI asks gets no system notice, which would cover the game: the small windows say that the
 *  app waits, and only the app shows what for. */
export function waitsInTheApp(news: string, workspaceId: string): boolean {
  return news === 'prompt' && workspaceId === COMPANION_WORKSPACE_ID
}
