import { useEffect, useState } from 'react'
import { useAnswering } from '../chat/chat-signs'

/** No question comes up in the middle of an answer of the AI, but one already there stays: what is about
 *  to be pressed does not run away. */
export function useAfterAnswer(about: string | null): boolean {
  const isAnswering = useAnswering()
  const [seen, setSeen] = useState<string | null>(null)
  useEffect(() => {
    if (!isAnswering) {
      setSeen(about)
    }
  }, [about, isAnswering])
  return !isAnswering || seen === about
}
