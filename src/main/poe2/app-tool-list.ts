import { POE2_APP_IDENTITY } from '../../shared/poe2/app-identity'
import { isToolHere } from '../../shared/poe2/build-tools/tool-names'
import { ATLAS_TOOL_DEFINITIONS } from './atlas-tools/tool-list'
import { ATTACHMENT_TOOL_DEFINITIONS } from './attachments/attachment-tool-list'
import { BUILD_TOOL_DEFINITIONS } from './build-tools/tool-list'
import { DOCUMENT_TOOL_DEFINITIONS } from './documents/tool-list'
import { FILTER_TOOL_DEFINITIONS } from './filter-tools/tool-list'
import { FILE_TOOL_DEFINITIONS } from './game-files/file-tool-list'
import { JEWEL_TOOL_DEFINITIONS } from './live/jewel-tool-list'
import { NOTEBOOK_TOOL_DEFINITIONS } from './notebook/tool-list'
import { TRADE_TOOL_DEFINITIONS } from './trade-tools/tool-list'

// poe2: the one list of the app's own tools. Each AI's door shows this list and calls `runAppTool`, so a
// new tool is added here and nowhere else (its name goes in src/shared/poe2/app-tools.ts). Orca's
// command line carries this file: keep out of it whatever runs a tool or knows the game's data.

export const APP_TOOL_DEFINITIONS = [
  ...FILE_TOOL_DEFINITIONS,
  ...ATTACHMENT_TOOL_DEFINITIONS,
  ...BUILD_TOOL_DEFINITIONS.filter(({ name }) => isToolHere(name)),
  ...ATLAS_TOOL_DEFINITIONS,
  ...FILTER_TOOL_DEFINITIONS,
  ...JEWEL_TOOL_DEFINITIONS,
  ...DOCUMENT_TOOL_DEFINITIONS,
  ...NOTEBOOK_TOOL_DEFINITIONS,
  ...(POE2_APP_IDENTITY.tradeValues ? TRADE_TOOL_DEFINITIONS : [])
]
