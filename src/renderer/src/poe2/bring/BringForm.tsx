import { useRef, useState } from 'react'
import { useBuild } from '../build/current-build'
import { guideOf } from '../build/guide-links'
import { useText } from '../i18n/use-text'
import { Icon } from '../shell/Icon'
import { Button } from '../system/Button'
import { Field } from '../system/Field'
import { useBring } from './bring-state'
import { answerBring, bringFiles, bringWritten, isBuildFile } from './bring-store'
import { linkInWords } from './build-in-text'
import '../styles/poe2-bring.css'

/** The link of a guide or of a build, or the code of one. */
export function BringLink({ page }: { page?: string | null }): React.JSX.Element {
  const { t } = useText()
  const [written, setWritten] = useState<string | null>(null)
  const reading = useBuild((state) => state.reading)
  const text = written ?? page?.replace(/^https:\/\//, '') ?? ''
  const link = linkInWords(text)
  const send = (said: string): void => {
    if (!said.trim() || reading) {
      return
    }
    setWritten(linkInWords(said) ? said : null)
    if (useBring.getState().open) {
      void answerBring(said)
    } else {
      bringWritten(said)
    }
  }
  return (
    <form
      className="bring-link"
      onSubmit={(event) => {
        event.preventDefault()
        send(text)
      }}
    >
      <Field
        label={t('bringField')}
        autoComplete="off"
        spellCheck={false}
        value={text}
        onChange={(event) => setWritten(event.target.value)}
        onPaste={(event) => {
          const files = [...event.clipboardData.files].filter(({ name }) => isBuildFile(name))
          const code = event.clipboardData.getData('text')
          if (files.length > 0) {
            event.preventDefault()
            void bringFiles(files)
          } else if (code.trimStart().startsWith('<')) {
            // One line would lose the breaks that separate the properties of each item.
            event.preventDefault()
            send(code)
          }
        }}
      />
      <Button type="submit" disabled={reading || !text.trim()}>
        {t(link && !guideOf(link) ? 'bringTake' : 'bringBeside')}
      </Button>
    </form>
  )
}

/** Where the files go. A drop anywhere on the window is the same: ../build/BuildDrop.tsx. */
export function BringDrop({ isPage = false }: { isPage?: boolean }): React.JSX.Element {
  const { t } = useText()
  const picker = useRef<HTMLInputElement>(null)
  const reading = useBuild((state) => state.reading)
  return (
    <div className="bring-drop">
      <Icon name="download" inherit size={32} />
      <p>
        <b>{t(isPage ? 'bringDropPage' : 'bringDropFiles')}</b>
        {t(isPage ? 'bringDropPageText' : 'bringDropAll')}
      </p>
      <input
        ref={picker}
        type="file"
        accept=".build,.xml,.zip,.html,.htm"
        multiple
        hidden
        onChange={(event) => {
          const chosen = [...(event.target.files ?? [])]
          if (chosen.length > 0) {
            void bringFiles(chosen)
          }
          event.target.value = ''
        }}
      />
      <Button disabled={reading} onClick={() => picker.current?.click()}>
        {t('bringChoose')}
      </Button>
    </div>
  )
}
