import type { Poe2DocumentsApi } from '../../../../shared/poe2/documents'
import type { Poe2NotebookApi } from '../../../../shared/poe2/notebook/ai-notes'

const nothing = async (): Promise<void> => {}

const pretendDocuments: Poe2DocumentsApi = {
  get: async () => [],
  leave: nothing,
  comeBack: nothing,
  undo: nothing,
  erase: nothing,
  save: async ({ name }) => ({ saved: name }),
  onChanged: () => () => {}
}

const pretendNotebook: Poe2NotebookApi = { onAsked: () => () => {}, answered: async () => {} }

/** What the AI writes for the person: its pages and its notes. */
export const pretendPages = { poe2Documents: pretendDocuments, poe2Notebook: pretendNotebook }
