/** Puts the cursor where the person writes, after a narrow window has turned to the conversation.
 *  While a build is being brought, the question's own field waits hidden behind that talk. */
export function focusQuestion(): void {
  requestAnimationFrame(() => {
    const field = ['.talk-field', '.poe2-compose']
      .map((place) => document.querySelector<HTMLTextAreaElement>(`${place} textarea`))
      .find(Boolean)
    field?.focus()
  })
}
