/** What the first call tells, and any that went wrong. The example is short on purpose, and says
 *  nothing of the game: a weak AI copies what it reads. */
export const HOW_TO_WRITE = `HOW TO WRITE A PAGE. Plain lines in "text", in the player's language. No HTML, no Markdown headings. Copy this shape:
[pagina] Title
promessa: what it solves, in one sentence
versao: the version of the game you checked
classe: only when it is for one class
assunto: campanha, build, itens, criacao, gemas, arvore, mapas or moedas
imagem: Exact English Name | caption
[aba] Short name
imagem: pintura forja
[passos] Title of the piece
- What to do | short note | bonus: what it gives
  How, on the lines under it. {Exact English Name} for an item or gem.
- What to leave | pule: why
[aba] Short name
[destaque] One idea
imagem: Exact English Name
One or two sentences beside the picture.
[fontes]
- Name | https://address
That is enough for a good page. Other pieces: [galeria] things with pictures, [linha do tempo] "- what | when", [faixa] one sentence over a painting, [sequencia], [itens], [cartoes], [lado] short reminders, [cuidados], and [comparacao] with "colunas: A | B" and rows "- a | b".
- Use real pictures of the subject: the very items and gems you speak of, or what the wiki page of it shows. A painting is only air.
- Make each guide its own: let the subject choose the pieces. A road wants [linha do tempo], a choice [comparacao], gear [galeria], how it works [sequencia]. Do not copy the order of the last one.
- Begin with what the player wants to solve, and a picture under [pagina]. One idea in each [aba], at most 7, with names of one to three words. Short sentences. Do not repeat the same piece in a row.
- "imagem:" is optional, under [pagina], [aba], a piece or a "- " line, where seeing helps. It is one of: the name of an item, gem or unique; "wiki File_name.png", a file you saw on poe2wiki.net; "pintura" and a class, atlas, forja or estrada; "anexo 1", a picture the player attached. Never another address. One that does not exist just does not show.
- Big page: one [aba] in each call, with the same id and "more": true until the last.
- To change a page: read it, then write with its id only the [aba] or piece asked. Never make another one. An [aba] with nothing under it leaves the page.
- Search first when you can. [fontes] has only pages you really opened, never one from memory. Put [?] after what you did not confirm.
- A name of the story (area, boss, character, quest) only as ||name||, also in a title. A picture that shows one: "imagem: ||name||".`

export const spoilersTold = (spoilers: boolean): string =>
  spoilers
    ? ''
    : 'The player wants no spoilers: leave names and pictures of the story out. What is between || is hidden from them: never say it.'
