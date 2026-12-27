import { ANTIGRAVITY_NO_GEMINI, isGeminiModel } from '../../../shared/poe2/antigravity'
import type { AcpStructuredOptions } from '../../acp/options/acp-structured-options'

/** The program may start on another maker's model, or on one it does not name. Answers the model it
 *  was moved to. */
export async function startOnGemini(
  options: Pick<AcpStructuredOptions, 'read' | 'concreteModelId'>,
  write: (model: string) => Promise<unknown>
): Promise<string | undefined> {
  const isOnGemini = (): boolean => isGeminiModel(options.concreteModelId() ?? '')
  if (isOnGemini()) {
    return undefined
  }
  const first = options.read().models[0]
  if (first) {
    await write(first.id)
  }
  if (!isOnGemini()) {
    throw new Error(ANTIGRAVITY_NO_GEMINI)
  }
  return options.concreteModelId()
}
