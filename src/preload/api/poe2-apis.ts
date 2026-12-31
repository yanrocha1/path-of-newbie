import { poe2AtlasApi } from './poe2-atlas-bridge'
import { poe2BuildApi } from './poe2-build-bridge'
import { poe2FollowApi } from './poe2-follow-bridge'
import { poe2AttachmentsApi } from './poe2-attachments-bridge'
import { poe2NotebookApi } from './poe2-notebook-bridge'
import { poe2ForgetApi } from './poe2-forget-bridge'
import { poe2PicturesApi } from './poe2-pictures-bridge'
import { poe2SavedDataApi } from './poe2-saved-data-bridge'
import { poe2GameFilesApi } from './poe2-game-files-bridge'
import { poe2AiAccessApi } from './poe2-ai-access-bridge'
import { poe2ApiKeysApi } from './poe2-api-keys-bridge'
import { poe2DocumentsApi } from './poe2-documents-bridge'
import { poe2EngineApi } from './poe2-engine-bridge'
import { poe2AntigravityApi } from './poe2-antigravity-bridge'
import { poe2AccountsApi } from './poe2-accounts-bridge'
import { poe2WebApi } from './poe2-web-bridge'
import { poe2SignInApi } from './poe2-sign-in-bridge'
import { poe2ReportApi } from './poe2-report-bridge'
import { poe2ToGameApi } from './poe2-to-game-bridge'
import { poe2SwapApi } from './poe2-swap-bridge'
import { poe2CopiedItemApi, poe2CopiedListApi, poe2LastValuesApi } from './poe2-copied-item-bridge'
import { poe2LevelingApi } from './poe2-leveling-bridge'
import { poe2PricesApi, poe2ShoppingApi } from './poe2-prices-bridge'
import { poe2SessionHelpApi } from './poe2-session-help-bridge'
import { poe2VersionApi } from './poe2-version-bridge'
import { poe2CountApi } from './poe2-count-bridge'
import { poe2LiveApi } from './poe2-live-bridge'
import { poe2ImproveApi } from './poe2-improve-bridge'
import { poe2PlanApi } from './poe2-plan-bridge'
import { poe2UseBuildApi } from './poe2-use-build-bridge'
import { poe2PathApi } from './poe2-path-bridge'
import { poe2WindowsApi } from './poe2-windows-bridge'

/** Every bridge of Path of Newbie, by its name in `window.api`. */
export const poe2Apis = {
  poe2Atlas: poe2AtlasApi,
  poe2Notebook: poe2NotebookApi,
  poe2Build: poe2BuildApi,
  poe2Follow: poe2FollowApi,
  poe2Web: poe2WebApi,
  poe2GameFiles: poe2GameFilesApi,
  poe2AiAccess: poe2AiAccessApi,
  poe2ApiKeys: poe2ApiKeysApi,
  poe2Attachments: poe2AttachmentsApi,
  poe2Forget: poe2ForgetApi,
  poe2Pictures: poe2PicturesApi,
  poe2SavedData: poe2SavedDataApi,
  poe2Engine: poe2EngineApi,
  poe2SignIn: poe2SignInApi,
  poe2Accounts: poe2AccountsApi,
  poe2Antigravity: poe2AntigravityApi,
  poe2Report: poe2ReportApi,
  poe2Swap: poe2SwapApi,
  poe2ToGame: poe2ToGameApi,
  poe2CopiedItem: poe2CopiedItemApi,
  poe2CopiedList: poe2CopiedListApi,
  poe2LastValues: poe2LastValuesApi,
  poe2Prices: poe2PricesApi,
  poe2SessionHelp: poe2SessionHelpApi,
  poe2Version: poe2VersionApi,
  poe2Count: poe2CountApi,
  poe2Live: poe2LiveApi,
  poe2Plan: poe2PlanApi,
  poe2Improve: poe2ImproveApi,
  poe2Path: poe2PathApi,
  poe2UseBuild: poe2UseBuildApi,
  poe2Shopping: poe2ShoppingApi,
  poe2Documents: poe2DocumentsApi,
  poe2Leveling: poe2LevelingApi,
  poe2Windows: poe2WindowsApi
}
