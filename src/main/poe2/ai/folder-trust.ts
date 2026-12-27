/** The app never marks its folder as trusted in the person's `~/.claude.json` or `~/.codex`: its
 *  conversations use nothing that trust would unlock. */
export const NO_FOLDER_TRUST = { agentWorkspaceTrustEnabled: false } as const
