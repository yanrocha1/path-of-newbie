import { APP_TOOLS } from '../../../shared/poe2/app-tools'
import { isGeminiModel } from '../../../shared/poe2/antigravity'
import { GAME_FILES_SERVER } from '../../../shared/poe2/game-files'
import type { AcpDialect, AcpRequestPresentation } from '../../acp/acp-dialects/acp-dialect'
import { ANTIGRAVITY_ACP_DIALECT } from '../../acp/acp-dialects/antigravity-dialect'
import { ANTIGRAVITY_MODEL_VARIANT_FAMILIES } from '../../acp/acp-dialects/antigravity-model-families'
import {
  antigravityQuestionForm,
  antigravityQuestionRequest
} from '../../acp/acp-dialects/antigravity-question-requests'
import { readAcpPermissionRequest } from '../../acp/protocol/acp-permission-requests'
import { acpPermissionPresentation } from '../../acp/requests/acp-timeline-requests'
import { antigravityAsked } from './asked'
import { JUDGED } from './answers'

const isJudged = (params: unknown): boolean =>
  JUDGED in Object(Object(Object(params).toolCall)._meta)

/** Only once or not at all: the program would keep an "always" in rules of its own. */
function onlyOnce(method: string, params: unknown): AcpRequestPresentation | undefined {
  const request =
    method === 'session/request_permission' ? readAcpPermissionRequest(params, () => {}) : null
  if (!request) {
    return undefined
  }
  const options = request.options.filter(
    ({ kind }) => kind === 'allow_once' || kind === 'reject_once'
  )
  const card = acpPermissionPresentation({ ...request, options })
  const change: unknown = Object(Object(request.toolCall._meta)[JUDGED]).change
  return card.body.kind === 'approval' && typeof change === 'string' && change
    ? { ...card, body: { ...card.body, detail: change } }
    : card
}

const geminiOnly = <T extends { id: string }>(models: readonly T[]): T[] =>
  models.filter(({ id }) => isGeminiModel(id))

/** Orca's way of speaking to the program, with the app's limits over it. */
export const ANTIGRAVITY_DIALECT: AcpDialect = {
  ...ANTIGRAVITY_ACP_DIALECT,
  request: (method, params) =>
    antigravityQuestionForm(method, params) ??
    (isJudged(params) ? undefined : antigravityQuestionRequest(method, params)) ??
    onlyOnce(method, params),
  toolName: (update) => {
    const asked = antigravityAsked(update, '')
    return asked.is === 'own' && APP_TOOLS.some((tool) => tool === asked.tool)
      ? `${GAME_FILES_SERVER}_${asked.tool}`
      : ANTIGRAVITY_ACP_DIALECT.toolName?.(update)
  },
  modelVariantFamilies: {
    ...ANTIGRAVITY_MODEL_VARIANT_FAMILIES,
    collapseChoices: (models) =>
      ANTIGRAVITY_MODEL_VARIANT_FAMILIES.collapseChoices(geminiOnly(models))
  },
  familyEfforts: (models, option) =>
    ANTIGRAVITY_ACP_DIALECT.familyEfforts!(
      models.filter(({ modelId }) => isGeminiModel(modelId)),
      option
    ),
  invalidOptionValue: (key, value) =>
    ANTIGRAVITY_ACP_DIALECT.invalidOptionValue?.(key, value) ??
    (key === 'model' && !isGeminiModel(value)
      ? 'Only Gemini models are used here with Antigravity.'
      : undefined),
  // Their own places in the app: the account in Settings, the model beside the message.
  withheldCommands: [
    'logout',
    'login',
    'model',
    'mcp',
    'permissions',
    'settings',
    'hooks',
    'skills'
  ]
}
