import termsFile from '../../../../../resources/poe2/TERMOS-DE-USO.txt?raw'

export type TermsPart = { heading: string | null; text: string }

/** The file people get with the app, Portuguese first, without its title: the window has one. */
export function termsOfUse(language: 'pt' | 'en', file: string = termsFile): TermsPart[] {
  const [portuguese = '', english = ''] = file.replaceAll('\r', '').split(/^={10,}$/m)
  const [, ...blocks] = (language === 'pt' ? portuguese : english).trim().split(/\n{2,}/)
  return blocks.map((block) => {
    const [first = '', ...rest] = block.split('\n')
    return /^\d+\. /.test(first)
      ? { heading: first, text: rest.join('\n') }
      : { heading: null, text: block }
  })
}
