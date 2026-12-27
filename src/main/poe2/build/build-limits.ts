/** Hard bounds protecting memory and CPU against untrusted build inputs. */
export const MAX_POB_CODE_BYTES = 512 * 1024
export const MAX_POB_XML_BYTES = 2 * 1024 * 1024
/** The game's planner files are a few dozen kilobytes. */
export const MAX_PLANNER_FILE_BYTES = 1024 * 1024
export const MAX_POB_XML_DEPTH = 32
export const MAX_POB_XML_NODES = 50_000
export const MAX_POB_TEXT_CHARS = 64 * 1024
/** One item can be named by thousands of slots, so the saved build is bounded apart from its XML. */
export const MAX_BUILD_ITEM_CHARS = 16 * 1024 * 1024
export const MAX_POB_FETCH_TIMEOUT_MS = 10_000
export const MAX_POB_REDIRECTS = 3
