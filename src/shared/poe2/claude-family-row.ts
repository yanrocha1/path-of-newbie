import type {
  AgentSessionOptionCatalog,
  CatalogModel,
  CatalogOption
} from '../agent-session/options/catalog-providers/agent-session-option-catalog-types'
import type { SessionOptionDescriptor } from '../native-chat/input/native-chat-session-options'
import type { TrackedNativeChatSessionOption } from '../native-chat/input/session-options/native-chat-session-option-state'
import { catalogEffortLevels } from '../agent-session/options/reconciliation/structured-agent-session-effective-effort'
import { unlistedModelLabel } from '../agent-session/options/model-catalog/model-id-label'

export const CLAUDE_FULL_NAME =
  /^claude-(fable|opus|sonnet|haiku)-(\d+)(?:-(\d{1,2}))?(?:-\d{8})?(?:\[1m\])?$/i

/** The family itself with the long window, which Haiku has not. */
const LONG_ALIAS = /^(fable|opus|sonnet)\[1m\]$/i

const HAIKU_WITHOUT_EFFORT = /^claude-haiku-4-5(?:-\d{8})?$/i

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
  const alias = LONG_ALIAS.exec(modelId ?? '')
  const [, name, major, minor] = alias ?? CLAUDE_FULL_NAME.exec(modelId ?? '') ?? []
  const family = name?.toLowerCase()
  const row = models.find((model) => model.id === family)
  if (!modelId || !family || !row || models.some((model) => model.id === modelId)) {
    return models
  }
  const version = Number(major) * 100 + Number(minor ?? 0)
  const isCurrent = alias !== null || version >= EVERY_LEVEL_SINCE[family]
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

const LEVELS = ['low', 'medium', 'high', 'xhigh', 'max']

/** The level Claude Code runs for a saved one the model lacks: the nearest below, or none at all. */
export function claudeEffortToRun(
  modelId: string | null,
  options: readonly CatalogOption[],
  saved: string
): string | undefined {
  if (HAIKU_WITHOUT_EFFORT.test(modelId ?? '')) {
    return undefined
  }
  const levels = catalogEffortLevels(options) ?? []
  const rank = LEVELS.indexOf(saved === 'ultracode' && !levels.includes('xhigh') ? 'xhigh' : saved)
  if (levels.includes(saved) || rank === -1) {
    return saved
  }
  return LEVELS.slice(0, rank).findLast((level) => levels.includes(level)) ?? saved
}

type Values = Readonly<Record<string, TrackedNativeChatSessionOption>>

/** What the picker says of the effort; a report is already what runs. */
export function withClaudeEffortToRun(
  agent: string,
  values: Values,
  modelId: string | null,
  options: readonly CatalogOption[]
): Values {
  const { effort, ...others } = values
  if (agent !== 'claude' || typeof effort?.value !== 'string' || effort.source === 'reported') {
    return values
  }
  const value = claudeEffortToRun(modelId, options, effort.value)
  return value === undefined ? others : { ...others, effort: { ...effort, value } }
}

/** With no model picked Claude runs its own default. The account's list says which; without it only
 *  the levels every reserve row takes are sure, whichever of them the default is. */
export function claudeDefaultModelEffort(
  catalog: AgentSessionOptionCatalog | null,
  source: string | null,
  saved: string | undefined
): SessionOptionDescriptor | null {
  const models =
    source === 'builtin'
      ? withHaikuEffort(catalog?.models ?? [])
      : source === 'host'
        ? (catalog?.models ?? []).filter((model) => model.isDefault)
        : []
  const efforts = models.map((model) => model.options.find((option) => option.id === 'effort'))
  const [first] = efforts
  if (first?.kind.type !== 'select') {
    return null
  }
  const choices = first.kind.choices.filter(({ value }) =>
    models.every((model) => catalogEffortLevels(model.options)?.includes(value))
  )
  const run =
    saved === undefined
      ? undefined
      : claudeEffortToRun(null, [{ ...first, kind: { ...first.kind, choices } }], saved)
  const currentValue = choices.some(({ value }) => value === run) ? run : undefined
  return {
    id: 'effort',
    label: first.label,
    category: 'thought_level',
    kind: { type: 'select', choices, currentValue },
    valueSource: currentValue === undefined ? 'unknown' : 'dispatched',
    transport: 'agent-session',
    settable: true
  }
}
