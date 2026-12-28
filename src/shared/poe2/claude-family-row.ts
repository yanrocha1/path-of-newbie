import type {
  AgentSessionOptionCatalog,
  CatalogModel
} from '../agent-session/options/catalog-providers/agent-session-option-catalog-types'
import { unlistedModelLabel } from '../agent-session/options/model-catalog/model-id-label'

const FULL_NAME = /^claude-(fable|opus|sonnet|haiku)-(\d+)(?:-(\d{1,2}))?(?:-\d{8})?(?:\[1m\])?$/i

/** The first version of each family that takes every level its reserve row offers. */
const EVERY_LEVEL_SINCE: Readonly<Record<string, number>> = {
  fable: 500,
  opus: 407,
  sonnet: 500,
  haiku: 505
}

/** Older versions Claude Code runs at fewer levels; it lowers the others without a word. */
const NOT_TAKEN: Readonly<Record<string, readonly string[]>> = {
  'opus-406': ['xhigh'],
  'sonnet-406': ['xhigh'],
  'opus-405': ['xhigh', 'max']
}

/** The reserve list as this chat draws it; a list that came from the account stays as it came. */
export function claudeReserveCatalog(
  catalog: AgentSessionOptionCatalog,
  state: { agent: string; source: string | null; modelId: string | null }
): AgentSessionOptionCatalog {
  return state.agent === 'claude' && state.source === 'builtin'
    ? { ...catalog, models: withClaudeFamilyRow(withHaikuEffort(catalog.models), state.modelId) }
    : catalog
}

/** Claude Code lists every level for the Haiku its alias runs; the reserve row is from before. */
function withHaikuEffort(models: readonly CatalogModel[]): CatalogModel[] {
  const effort = models
    .find((model) => model.id === 'opus')
    ?.options.find((option) => option.id === 'effort')
  return models.map((model) =>
    model.id === 'haiku' && effort && model.options.length === 0
      ? { ...model, options: [effort] }
      : model
  )
}

/** Claude names a model in full (`claude-opus-5-6`) where the reserve list has only its family
 *  (`opus`): that model takes the family's row, or its own beside it when it is an older one. */
function withClaudeFamilyRow(models: CatalogModel[], modelId: string | null): CatalogModel[] {
  const [, name, major, minor] = FULL_NAME.exec(modelId ?? '') ?? []
  const family = name?.toLowerCase()
  const row = models.find((model) => model.id === family)
  if (!modelId || !family || !row || models.some((model) => model.id === modelId)) {
    return models
  }
  const version = Number(major) * 100 + Number(minor ?? 0)
  const isCurrent = version >= EVERY_LEVEL_SINCE[family]
  const notTaken = isCurrent ? [] : NOT_TAKEN[`${family}-${version}`]
  if (!notTaken) {
    return models
  }
  const named: CatalogModel = {
    id: modelId,
    label: unlistedModelLabel('claude', modelId),
    description: modelId,
    // Only the levels are the family's: nothing says a pinned version has its Fast mode.
    options: row.options.flatMap((option) =>
      option.id === 'effort' && option.kind.type === 'select'
        ? [
            {
              ...option,
              kind: {
                ...option.kind,
                choices: option.kind.choices.filter((choice) => !notTaken.includes(choice.value))
              }
            }
          ]
        : []
    )
  }
  return isCurrent
    ? models.map((model) => (model === row ? { ...named, isDefault: row.isDefault } : model))
    : [...models, named]
}
