import { useEffect, useState } from 'react'
import { canTakeFiles, giveFiles, useDragging } from '../chat/compose/dropped-files'
import { useBring } from '../bring/bring-state'
import { bringFiles, isBuildFile } from '../bring/bring-store'
import { useText, type TextKey } from '../i18n/use-text'
import { Icon } from '../shell/Icon'
import { BUILD_ERRORS } from './build-error-text'
import { importDroppedBuild, useBuild } from './current-build'
import '../styles/poe2-bring.css'

/** The conversation takes any file there, for its next message. */
const CONVERSATION = '.left-side'

const isBuild = ({ name }: File): boolean => isBuildFile(name)

const inConversation = (event: DragEvent): boolean =>
  event.target instanceof Element && event.target.closest(CONVERSATION) !== null

/** The problem report takes every picture while it is open: nothing else on the window can be reached. */
const inReport = (event: DragEvent): boolean =>
  event.target instanceof Element && event.target.closest('dialog:has(.report)') !== null

/** Lets the person drop a build file anywhere on the window. */
export function BuildDrop(): React.JSX.Element | null {
  const { t } = useText()
  const [over, setOver] = useState(false)
  const [problem, setProblem] = useState<TextKey | null>(null)
  useEffect(() => {
    const hasFiles = (event: DragEvent): boolean =>
      event.dataTransfer?.types.includes('Files') ?? false
    const onOver = (event: DragEvent): void => {
      const isReport = inReport(event)
      const isTalk = isReport || inConversation(event)
      const bringing = !isReport && useBring.getState().open
      const isTaken = isTalk && !bringing && canTakeFiles()
      setOver(hasFiles(event) && !isTalk)
      useDragging.setState({ over: hasFiles(event) && isTaken })
      if (hasFiles(event) && (!isTalk || isTaken)) {
        event.preventDefault()
      }
      if (hasFiles(event) && isTaken && event.dataTransfer) {
        // Orca's own pane takes no file here, and would tell the browser to drop none.
        event.dataTransfer.dropEffect = 'copy'
        event.stopPropagation()
      }
    }
    const onLeave = (event: DragEvent): void => {
      if (event.relatedTarget === null) {
        setOver(false)
        useDragging.setState({ over: false })
      }
    }
    const onDrop = (event: DragEvent): void => {
      setOver(false)
      useDragging.setState({ over: false })
      const files = [...(event.dataTransfer?.files ?? [])]
      if (files.length > 0 && inReport(event)) {
        event.preventDefault()
        event.stopPropagation()
        giveFiles(files)
        return
      }
      const talks = useBring.getState().open || inConversation(event)
      if (files.length > 0 && inConversation(event) && !useBring.getState().open) {
        if (giveFiles(files)) {
          event.preventDefault()
          event.stopPropagation()
          return
        }
      }
      if (files.length === 0 || (inConversation(event) && !files.some(isBuild))) {
        return
      }
      event.preventDefault()
      event.stopPropagation()
      const [file] = files
      if (!file) {
        return
      }
      setProblem(null)
      // Several files are phases of a guide, and a saved page may have more than one build.
      if (files.length > 1 || (isBuild(file) && (talks || !/\.(?:build|xml)$/i.test(file.name)))) {
        void bringFiles(files)
        return
      }
      void importDroppedBuild(file).then((read) => {
        const { error } = useBuild.getState()
        setProblem(!read && error ? BUILD_ERRORS[error] : null)
      })
    }
    // First of all: the conversation would attach a .build file as any other.
    window.addEventListener('dragover', onOver, true)
    window.addEventListener('dragleave', onLeave, true)
    window.addEventListener('drop', onDrop, true)
    return () => {
      window.removeEventListener('dragover', onOver, true)
      window.removeEventListener('dragleave', onLeave, true)
      window.removeEventListener('drop', onDrop, true)
    }
  }, [])
  if (over) {
    return (
      <div className="build-drop over">
        <Icon name="download" size={30} />
        {t('dropHere')}
      </div>
    )
  }
  return problem ? (
    <div className="build-drop" role="alert">
      <Icon name="alert" size={24} />
      <p>{t(problem)}</p>
      <button type="button" aria-label={t('close')} onClick={() => setProblem(null)}>
        <Icon name="close" />
      </button>
    </div>
  ) : null
}
