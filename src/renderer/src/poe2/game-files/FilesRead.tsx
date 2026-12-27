import { useText } from '../i18n/use-text'

/** The quiet line in the conversation that tells which files the AI read. */
export function FilesRead(props: {
  files: readonly string[]
  listed: boolean
}): React.JSX.Element | null {
  const { t } = useText()
  if (props.files.length === 0 && !props.listed) {
    return null
  }
  return (
    <p className="files-read">
      {props.files.length > 0
        ? t('gameFilesRead', { files: props.files.join(', ') })
        : t('gameFilesListed')}
    </p>
  )
}
