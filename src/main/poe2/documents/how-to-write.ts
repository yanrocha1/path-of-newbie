/** What the first call tells, and any that went wrong. The example is short on purpose, and says
 *  nothing of the game: a weak AI copies what it reads. */
export const HOW_TO_WRITE = `HOW TO WRITE A PAGE. Plain lines in "text", in the player's language. No HTML, no Markdown headings.
[pagina] Title
promessa: what it gives, in one sentence
versao: the version of the game you checked
classe: only when it is for one class
assunto: campanha, build, itens, criacao, gemas, arvore, mapas or moedas
[aba] Name of a part (leave out in a short page)
[passos] Title of the piece
- What to do | short note | bonus: what it gives
  How, on the lines under it. {Exact English Name} for an item or gem.
- What to leave | pule: why
[fontes]
- Name | https://address
Other pieces: [lado] short reminders, [itens], [cartoes], [sequencia], [cuidados], and [comparacao] with "colunas: A | B" and rows "- a | b".
- Big page: one [aba] in each call, with the same id and "more": true until the last.
- To change a page: read it, then write with its id only the [aba] or piece asked. Never make another one. An [aba] with nothing under it leaves the page.
- Search first when you can. [fontes] has only pages you really opened, never one from memory. Put [?] after what you did not confirm.
- A name of the story (area, boss, character, quest) only as ||name||, also in a title.`

export const spoilersTold = (spoilers: boolean): string =>
  spoilers
    ? ''
    : 'The player wants no spoilers: leave names of the story out. What is between || is hidden from them: never say it.'
