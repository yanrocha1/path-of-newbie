/** Two pictures of the window later the dialog is gone from it; a hidden window draws none. */
const drawn = (): Promise<void> =>
  Promise.race([
    new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
    ),
    new Promise<void>((resolve) => setTimeout(resolve, 300))
  ])

/** The app as it is behind the report's own window. Null when there is no picture. */
export async function photographApp(inside: Element): Promise<File | null> {
  const dialog = inside.closest('dialog')
  dialog?.setAttribute('data-away', '')
  try {
    await drawn()
    const picture = await window.api.poe2Report.photo()
    return picture && new File([picture.slice()], 'app.png', { type: 'image/png' })
  } catch {
    return null
  } finally {
    dialog?.removeAttribute('data-away')
  }
}
