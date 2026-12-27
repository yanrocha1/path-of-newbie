/** What the AI does with the pages it makes. Only the name: Orca's small processes load this. */
export const DOCUMENT_TOOLS = ['documents'] as const
export type DocumentTool = (typeof DOCUMENT_TOOLS)[number]
