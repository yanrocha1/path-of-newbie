import type { ptAttachments } from './pt-attachments'

/** The files a person puts in the conversation. */
export const enAttachments: Record<keyof typeof ptAttachments, string> = {
  attachReading: 'Reading the file',
  attachBuild: 'Build',
  attachLevel: 'level {n}',
  attachBuilds: '{n} builds',
  attachRemove: 'Remove {name}',
  attachDrop: 'Drop to attach to the message',
  attachSize: 'Too big: {name}. The most is {n} MB per file.',
  attachCount: 'You can attach up to {n} files per message. Left out: {name}.',
  attachPrivate:
    'I did not attach {name}: it seems to hold a password, key or login, and that never goes to the AI.',
  attachFailed:
    'I could not read {name}. See if another program is using it. From a folder, attach the files inside.',
  attachGone:
    'Gone from the disk and out of the message: {name}. Attach it again or send without it.',
  attachPicture: 'I could not open the picture {name}. Try another, in PNG or JPG.',
  attachNoPictures: 'This AI does not see pictures, so I did not attach {name}.',
  attachBlind: 'The free AI may not see pictures: say in words what is in it.',
  attachPdf:
    '{ai} does not read PDFs here, only Claude does: of {name} it will know only the name.',
  attachUnread: 'No AI reads this kind of file: of {name} it will know only the name.'
}
