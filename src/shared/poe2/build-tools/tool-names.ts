import { POE2_APP_IDENTITY } from '../app-identity'
import { COPIED_LIST_ON } from '../copied-item/copied-list-on'

/** What the AI may do with the app's own engine. Only `use_build` changes which build is in use,
 *  by the person's click or, with full access, at once when they ask. */
export const BUILD_TOOLS = [
  'see_build',
  'try_changes',
  'check_swap',
  'new_build',
  'find_names',
  'offer_build',
  'list_builds',
  'use_build',
  'review_items',
  'rank_copied_items',
  'see_shopping',
  'plan_shopping',
  'pick_piece',
  'choose_set',
  'mark_piece',
  'set_leveling'
] as const
export type BuildTool = (typeof BUILD_TOOLS)[number]

/** They work on what the AI found for sale: a version that never asks the trade site has none. */
export const FROM_SITE_TOOLS: ReadonlySet<BuildTool> = new Set(['pick_piece', 'choose_set'])

/** What this version of the app has. */
export const isToolHere = (name: BuildTool): boolean =>
  (POE2_APP_IDENTITY.tradeValues || !FROM_SITE_TOOLS.has(name)) &&
  (COPIED_LIST_ON || name !== 'rank_copied_items')
