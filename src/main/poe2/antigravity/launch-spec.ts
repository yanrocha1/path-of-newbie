import {
  ANTIGRAVITY_BUSY,
  ANTIGRAVITY_SIGNED_OUT,
  isGeminiModel
} from '../../../shared/poe2/antigravity'
import { windowsLocalAppDataBinDirectories } from '../../acp/launch/acp-windows-install-directories'
import type { AcpLaunchSpec } from '../../acp/launch/acp-launch-contract'
import { AcpListingRefused } from '../../acp/discovery/acp-listing-account'
import { deliverAntigravityInstructions } from '../../acp/launch/acp-instructions'
import { AGY_CONVERSATION_BACKEND } from '../../antigravity/agy-conversation-backend'
import { parseAgyModelListing } from '../../antigravity/antigravity-model-listing'
import { resumeInvocationFromOptions } from '../../native-chat/conversation-adoption/structured-agent-cli-conversations'
import { AgentSessionAcquisitionRefusal } from '../../native-chat/agent-session-wire/providers/structured-agent-session-adapter-errors'
import { programsHome } from '../../../shared/poe2/person-home'
import { ANTIGRAVITY_DIALECT } from './dialect'
import {
  antigravityHome,
  antigravityHomeArgs,
  isAntigravitySignedIn,
  prepareAntigravityHome
} from './home'
import { isAntigravityAnswering } from './watch'

const HOME_VARIABLE = 'GEMINI_HOME'

/** Google's installer puts the program in the person's own folder, which is not the AI's here. */
export const antigravityInstallFolders = (env: Readonly<Record<string, string>>) =>
  process.platform === 'win32' ? windowsLocalAppDataBinDirectories(env, programsHome(), 'agy') : []

/**
 * How the app opens Antigravity. Apart from Orca's on purpose: that one uses the login and settings
 * of the person's own program, runs in the background and may approve everything.
 */
export const ANTIGRAVITY_LAUNCH_SPEC: AcpLaunchSpec = {
  agent: 'antigravity',
  command: 'agy',
  ignoreAgentCommandSetting: true,
  args: () => [
    'acp',
    ...antigravityHomeArgs(),
    '--include-default-customizations=false',
    '--disable-telemetry'
  ],
  env: { AGY_CLI_DISABLE_AUTO_UPDATE: 'true', AGY_CLI_FORCE_FILE_TOKEN_STORAGE: '1' },
  dialect: ANTIGRAVITY_DIALECT,
  loginCommand: [],
  account: {
    pin: { accountHomeVariable: HOME_VARIABLE },
    resolve: async () => ({ variable: HOME_VARIABLE, path: antigravityHome() }),
    // One house for all of them, wherever an old conversation says it was.
    environment: (_home, env) => ({ ...env, [HOME_VARIABLE]: antigravityHome() }),
    prepare: async (_env, _auth, assertCurrent, purpose = 'chat') => {
      if (!isAntigravitySignedIn()) {
        throw purpose === 'listing'
          ? new AcpListingRefused(ANTIGRAVITY_SIGNED_OUT)
          : new AgentSessionAcquisitionRefusal(ANTIGRAVITY_SIGNED_OUT, 'notSignedIn')
      }
      if (purpose === 'chat' && isAntigravityAnswering()) {
        throw new AgentSessionAcquisitionRefusal(ANTIGRAVITY_BUSY)
      }
      await prepareAntigravityHome()
      assertCurrent?.()
    }
  },
  // The first whose options for a home of its own were seen; older ones have no file for the login.
  minimumVersions: ['1.6.3'],
  installDirectories: ({ env }) => antigravityInstallFolders(env),
  modelDiscovery: {
    kind: 'command',
    args: ['models'],
    parse: (told) => parseAgyModelListing(told).filter(({ id }) => isGeminiModel(id)),
    listingNamesConfiguredModel: false,
    // With nobody signed in, asking could open a sign-in the person did not click for.
    supportsVersion: () => isAntigravitySignedIn()
  },
  instructions: deliverAntigravityInstructions,
  compaction: true,
  transcriptImport: null,
  sessionHistory: {
    rowAgents: ['antigravity'],
    rowSessionId: (link) => link.handle.nativeId,
    parseResumeArgs: (args) =>
      resumeInvocationFromOptions(args, {
        targetless: [],
        markers: ['--conversation', '-conversation']
      })
  },
  privateTempDirectory: true,
  resumePreference: 'resume',
  conversationBackend: AGY_CONVERSATION_BACKEND,
  // And no `textTaskHome`: no task of Orca's ever runs on this account by itself.
  keepsEverySession: true
}
