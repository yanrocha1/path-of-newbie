import { X } from 'lucide-react'
import { FileTypeIcon } from '@/components/icons/FileTypeIcon'
import { nativeChatFileType } from '@/components/native-chat/files/NativeChatFileCard'
import { useText } from '../../i18n/use-text'
import { Ember } from '../../shell/Ember'
import type { AttachedFile } from './attached-files'

type T = ReturnType<typeof useText>['t']

/** What a chip says under the name: the class and the level of a build, or the type of any other. */
function about({ name, kept }: AttachedFile, t: T): string {
  if (!kept) {
    return t('attachReading')
  }
  const { build } = kept
  if (!build) {
    return nativeChatFileType(name)
  }
  const said = [
    build.character,
    build.level === null ? '' : t('attachLevel', { n: build.level }),
    build.count > 1 ? t('attachBuilds', { n: build.count }) : ''
  ]
  return [t('attachBuild'), ...said].filter(Boolean).join(' · ')
}

/** The files of a message as small chips; with `onRemove`, one still being written. */
export function AttachedFiles(props: {
  files: readonly AttachedFile[]
  onRemove?: (id: string) => void
}): React.JSX.Element {
  const { t } = useText()
  const { files, onRemove } = props
  return (
    <>
      {files.map((file) => {
        const name = file.kept?.build?.name || file.name
        return (
          <div
            key={file.id}
            className="attached-file"
            title={file.name}
            aria-busy={file.kept === null}
            data-kind={file.kept?.kind}
          >
            {file.kept ? (
              <FileTypeIcon filePath={file.name} className="size-4" />
            ) : (
              <Ember moving size={18} />
            )}
            <span className="attached-words">
              <b>{name}</b>
              <small>{about(file, t)}</small>
            </span>
            {onRemove ? (
              <button
                type="button"
                aria-label={t('attachRemove', { name })}
                title={t('attachRemove', { name })}
                onClick={() => onRemove(file.id)}
              >
                <X className="size-3.5" />
              </button>
            ) : null}
          </div>
        )
      })}
    </>
  )
}
