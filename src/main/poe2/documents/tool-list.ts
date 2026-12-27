import type { DocumentTool } from '../../../shared/poe2/documents/tool-names'
import { object, text, type ObjectSchema } from '../build-tools/tool-schema'

// Every conversation pays for these words, so how to write a page is only told by the first call.

export const DOCUMENT_TOOL_DEFINITIONS: readonly {
  name: DocumentTool
  description: string
  inputSchema: ObjectSchema
}[] = [
  {
    name: 'documents',
    description:
      'Pages you make in the app: a guide, step by step, comparison or plan the player asks for and no screen has. Never for a build, the tree, leveling or the Atlas route: those have their own tools. Call it empty first: it lists the pages and says how to write one.',
    inputSchema: object({
      action: {
        type: 'string',
        description: 'remove: only when the player asks.',
        enum: ['list', 'read', 'write', 'remove']
      },
      id: text('Of a page there is.'),
      text: text('To write: the new page, or only the parts to change.'),
      more: { type: 'boolean', description: 'Other parts still come.' }
    })
  }
]
