import { useMemo } from 'react'

/** The object of before while the new one says the same, so that what is made of it is not made again.
 *  Only for plain data. */
export function useSame<T>(content: T): T {
  const written = JSON.stringify(content)
  return useMemo(() => JSON.parse(written) as T, [written])
}
