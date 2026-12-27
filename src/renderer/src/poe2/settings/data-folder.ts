/** The app names the AI's own folder; the choices, the build and the conversations are beside it. */
export function dataFolderOf(aiFolder: string): string {
  return aiFolder.replace(/[\\/]floating-workspace[\\/]?$/, '')
}
