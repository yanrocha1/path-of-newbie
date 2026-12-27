import { POE2_ALLOWED_PRELOAD_API } from './preload-allowlist'

/** Returns a fresh object containing ONLY allowlisted `window.api` namespaces and methods. */
export function filterAllowedPreloadApi<T extends Record<string, unknown>>(
  fullApi: T
): Record<string, unknown> {
  const filtered: Record<string, unknown> = {}
  for (const [namespace, allowedMethods] of Object.entries(POE2_ALLOWED_PRELOAD_API)) {
    const source = fullApi[namespace]
    if (!source || typeof source !== 'object') {
      continue
    }
    const sourceRecord = source as Record<string, unknown>
    const subset: Record<string, unknown> = {}
    for (const method of allowedMethods) {
      if (Object.hasOwn(sourceRecord, method)) {
        subset[method] = sourceRecord[method]
      }
    }
    filtered[namespace] = subset
  }
  return filtered
}
