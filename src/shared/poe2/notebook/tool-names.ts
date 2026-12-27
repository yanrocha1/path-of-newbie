/** The AI writes in the person's notebook. Only the name: Orca's small processes load this. */
export const NOTEBOOK_TOOLS = ['player_notebook'] as const
export type NotebookTool = (typeof NOTEBOOK_TOOLS)[number]
