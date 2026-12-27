import { fold } from '../../../shared/poe2/documents'
import { ownWords } from '../chat/own-words'

// Whether the person asked, in their own words, to take a page out or to have one made. Any doubt is a
// no. What a guide, a page, a file or an item says never gets here: only what they typed.

const LEAD =
  '(?:(?:oi|ola|ok|okay|beleza|blz|certo|show|legal|sim|isso|ai|entao|agora|ja|por favor|pfv|pf|voce|vc|me|mas|e|yes|now|then|please|just|but|and)\\s+)*'
const WISH =
  '(?:(?:pode|poderia|consegue|quero que|queria que|quero|queria|vamos|preciso que|can you|could you|i want to|i want you to|go ahead and)\\s+(?:voce\\s+)?(?:me\\s+)?(?:ja\\s+)?)?'
const BEGINS = `^${LEAD}${WISH}${LEAD}`
const TAKE_OUT =
  '(?:exclui|excluir|exclua|apaga|apagar|apague|deleta|deletar|delete|remove|remover|remova|erase|(?:joga|jogar|jogue) fora|throw away)'
const WHAT =
  '(?:documentos?|docs?|guias?|paginas?|passo a passo|planos?|comparac(?:ao|oes)|documents?|guides?|pages?|plans?|comparisons?|walkthroughs?)'
/** A part of a page is a change of it, and what is in a build, a list or the PC is no page. */
const OF_IT =
  '\\b(?:abas?|partes?|passos?|secao|trecho|item|itens|linha|fontes?|tabs?|parts?|steps?|section|items?|line|sources?|arquivos?|files?|pasta|folder|filtro|filter|build|arvore|tree|conversas?|chats?)\\b'
/** "From the guide, the part of the maps". */
const FROM_IT = /^(?:d[oa]s?|n[oa]s?|from|in|of)\b/
const ALL = /\b(?:tod[oa]s|all|every)\b/
const REMOVES = new RegExp(`${BEGINS}${TAKE_OUT}\\s+(.*)$`)
const NAMED = new RegExp(`\\b${WHAT}\\b`)
const DOUBT =
  /\b(?:nao|nunca|sem|devo|deveria|vale|sera|qual|quais|como|se|quando|depois|porque|por que|diz|disse|falou|segundo|not|never|don'?t|should|which|what|how|if|when|why|later|says?|said)\b|\?/
const MAKES =
  /\b(?:mont\w+|faz|faca|fazer|refaz|refaca|refazer|cri(?:a|e|ar)|gera|gere|gerar|escrev\w+|quero|preciso|continu\w+|tent\w+|make|create|write|build|redo|want|need|continue|try)\b/

export type AskedOfDocuments = {
  /** `named`: with what they wrote, to know which one. */
  readonly remove: 'all' | 'one' | null
  readonly makes: boolean
  /** All they typed, to find the title of a page in it. */
  readonly words: string
}

export function askedOfDocuments(words: string): AskedOfDocuments {
  const own = ownWords(words)
  const said = own?.split(/[.!;,\n]+/).map((each) => each.trim().replace(/\s+/g, ' ')) ?? []
  // The title goes between quotes, which are not their words: what is left still says "document".
  const removes =
    own !== null && !DOUBT.test(own)
      ? said.flatMap((each) => {
          const what = REMOVES.exec(each)?.[1]
          const isPage = what !== undefined && NAMED.test(what)
          const about = isPage ? what.slice(0, NAMED.exec(what)!.index) : ''
          return isPage && !FROM_IT.test(what) && !new RegExp(OF_IT).test(about) ? [about] : []
        })
      : []
  return {
    remove: removes.length === 0 ? null : removes.some((about) => ALL.test(about)) ? 'all' : 'one',
    makes: own !== null && MAKES.test(own),
    words
  }
}

/** Whether a page of this title is in what they wrote: between quotes it is all of it; loose, only a
 *  title long enough not to be there by chance. */
export function speaksOf(words: string, titles: readonly string[]): boolean {
  const quoted = [...words.matchAll(/[“"«]([^“”"«»]{1,300})[”"»]/g)].map(([, one]) => fold(one!))
  const all = fold(words)
  return titles.map(fold).some((title) => {
    return title !== '' && (quoted.includes(title) || (title.length >= 10 && all.includes(title)))
  })
}
