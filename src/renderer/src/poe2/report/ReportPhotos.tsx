import { useEffect, useState } from 'react'
import { useText } from '../i18n/use-text'
import { changeDraft, useReportDraft } from './report-draft'
import { REPORT_TEXT } from './report-words'

function Photo({ file, label }: { file: File; label: string }): React.JSX.Element {
  const [source, setSource] = useState<string>()
  useEffect(() => {
    const url = URL.createObjectURL(file)
    setSource(url)
    return () => URL.revokeObjectURL(url)
  }, [file])
  return <img src={source} alt={label} />
}

export function ReportPhotos(): React.JSX.Element | null {
  const { l } = useText()
  const photos = useReportDraft((draft) => draft.photos)
  return photos.length === 0 ? null : (
    <ul className="photos">
      {photos.map((file, index) => {
        const label = `${l(REPORT_TEXT.photo)} ${index + 1}`
        return (
          // The same picture may be there twice.
          // oxlint-disable-next-line react/no-array-index-key
          <li key={`${index} ${file.name} ${file.lastModified}`}>
            <Photo file={file} label={label} />
            <button
              type="button"
              className="action"
              aria-label={`${l(REPORT_TEXT.removeImage)}: ${label}`}
              onClick={() => changeDraft({ photos: photos.filter((_, at) => at !== index) })}
            >
              {l(REPORT_TEXT.removeImage)}
            </button>
          </li>
        )
      })}
    </ul>
  )
}
