import { expect, it } from 'vitest'
import { noteId, savedNotebook } from '../notebook'
import { withAiNote } from './ai-notes'
import { asksChange } from './note-rules'

/** Whether the message opens a line the person wrote, of something else, for the AI to erase. */
const opensTheirs = (message: string): boolean => {
  const line = 'Odeio gelo'
  const wish = {
    action: 'erase' as const,
    id: noteId(line),
    kind: 'prefer' as const,
    text: '',
    isAsked: false,
    isChange: asksChange(message),
    message
  }
  return withAiNote(savedNotebook({ notes: [line] }), wish, 1).book !== null
}

const ONLY_TALK = [
  'Ficou na memória aquele mapa. Troco a bota?',
  'Ficou na memória aquele mapa, troca a bota pra mim',
  'O jogo travou por falta de memória',
  'O jogo travou por falta de memória, mudo alguma coisa no gráfico?',
  'Minha memória RAM é de 8 GB, troco por 16?',
  'Troca a memória RAM resolve o travamento?',
  'Troquei a memória do PC e o jogo ainda cai',
  'Muda a memória virtual ajuda?',
  'Tira da memória RAM os outros programas?',
  'De memória eu acho que era 20%',
  'De memória eu acho que era 20%, troca o anel?',
  'Não me sai da memória aquele chefe, mudo a arma?',
  'Aquele chefe não sai da memória. Apaga a luz e vamos de novo',
  'Tenho memória fraca, troca os nomes por apelidos',
  'Na memória do jogo tem algo que muda o dano?',
  'Essa luta ficou na minha memória, tira print',
  'Sua memória é boa! Troca o anel agora?',
  'A memória da IA apaga sozinha?',
  'A memória da IA é boa. Mudo de arma?',
  'Como apago a memória da IA?',
  'Se eu apagar algo da memória da IA, volta?',
  'Não apaga nada da memória da IA',
  'Por favor não apaga isso do caderno',
  'Quando fecho o app ele apaga isso da memória da IA',
  'Apaga isso da sua memória toda vez que abro o app',
  'Você apaga coisas da sua memória?',
  'Consegue apagar coisas da memória da IA?',
  'Apaga isso do caderno? Não, deixa pra lá',
  'Esquece o caderno, vamos falar de mapa',
  'Meu amigo disse, apaga isso do caderno',
  'Troca a bota que está no caderno?',
  'Atualiza minha build com base nas suas notas',
  'Troca a bota pela das anotações',
  'Tira o melhor da sua memória',
  'Correct me from your memory',
  'Change my ring to what is in your notes',
  'Remove the boots in your notes and use others',
  'Troca a bota como está nas minhas anotações',
  'Está anotado no meu caderno de papel, troca a bota?',
  'Anotou aí? Agora troca o anel',
  'Você anotou o anel. Troco a bota?',
  'Meu notebook esquenta, mudo o gráfico?',
  'Troca a bota e depois olha no caderno',
  'Não lembro a memória que o jogo pede, atualizo o driver?',
  'Lembra daquele mapa? Troco a bota?',
  'Você lembra qual anel eu troquei?',
  'Lembro que mudaram o passivo',
  'Me lembra de trocar a bota no nível 40',
  'Tira uma dúvida: o jogo tem vazamento de memória?',
  'There is a memory leak, should I change the settings?',
  'The game has a memory leak. Change the boots?',
  'From memory it was 20%, should I change the ring?',
  'From memory, change the boots at level 40',
  'I did that tree from memory, remove a point?',
  'In memory of my old witch, I changed the name',
  'I have 8 GB of memory, will an update help?',
  'Your memory is good! Do I change the ring?',
  'Change your memory settings to dual channel, they said',
  'Does the AI memory delete itself?',
  'How do I delete something from the AI memory?',
  'Do not erase that from the AI memory',
  "Please don't delete your notes",
  'Can you delete things from your memory?',
  'If I delete that from your memory, will it come back?',
  'Change the boots to the ones in your notes',
  'My notebook runs hot, do I change the graphics?',
  'That fight is burned into my memory, change the gem?',
  'Do you remember the ring? Change the boots now',
  'Remember that boss? I removed the helmet',
  'Forget the notebook, tell me about maps'
]

/** As the app called it until 0.16.0. */
const ASKED_BEFORE = [
  'apaga isso do caderno',
  'Apague isso do caderno, por favor.',
  'por favor, apaga isso das anotações',
  'Oi, então apaga isso do caderno!',
  'tira isso do caderno',
  'apaga isso do caderno, qual arma pego?',
  'Pode apagar isso do caderno?',
  'você pode tirar isso das suas notas?',
  'quero que você apague isso das anotações',
  'corrige suas notas',
  'esquece isso que você anotou',
  'apaga o que você anotou',
  'esqueça que uso arco, apaga do caderno',
  'Apaga todas as anotações',
  'Atualiza suas anotações, agora uso arco',
  'Muda no caderno: agora jogo de arco',
  'troca arco por lança no caderno',
  'não quero mais isso no caderno',
  'Anotou errado no caderno. Apaga isso',
  'erase that from the notebook',
  'Please delete that from your notes.',
  'can you remove that from your notes?',
  'correct your notes',
  'forget what you noted',
  "I don't want that in your notes anymore",
  'change bow to spear in your notes'
]

/** As it is called now. */
const ASKED_NOW = [
  'apaga isso da memória da IA',
  'Apague isso da Memória da IA, por favor.',
  'tira isso da sua memória',
  'esquece isso da sua memória',
  'Pode apagar isso da memória da IA?',
  'quero que você tire isso da memória da IA',
  'corrige isso na memória da IA',
  'muda na memória da IA que agora uso arco',
  'troca arco por lança na memória da IA',
  'atualiza a memória da IA: agora uso arco',
  'limpa a memória da IA',
  'não quero mais isso na memória da IA',
  'Na memória da IA, apaga isso',
  'erase that from the AI memory',
  'Please delete that from the AI memory.',
  'remove that from your memory',
  'can you erase that from your memory?',
  'I want you to forget that from your memory',
  'change bow to spear in the AI memory',
  'update the AI memory: I play bow now',
  'clear the AI memory',
  "I don't want that in the AI memory anymore"
]

it.each(ONLY_TALK)('takes no wish to erase from: %s', (message) => {
  expect(opensTheirs(message)).toBe(false)
})

it.each([...ASKED_BEFORE, ...ASKED_NOW])('does as asked with: %s', (message) => {
  expect(opensTheirs(message)).toBe(true)
})

// The rule of 0.16.0, whole. It may only have grown by the new name.
const WAS_CHANGE =
  /\b(?:corrig\w+|corrij\w+|mud[aeo]\w*|troc\w+|troque\w*|atualiz\w+|apag\w+|tir[aeo]\w*|remov\w+|esquec\w+|correct\w*|chang\w+|updat\w+|eras\w+|delet\w+|forget)\b/
const WAS_NO_LONGER =
  /\b(?:nao (?:\w+ ){1,3}mais(?! (?:que|do que|barat|car|fort|frac|rapid|lent|alt|baix|bo[mn]|facil|dific|simpl|segur)\w*)|mudei de (?:ideia|opiniao)|desconsider\w+|esquec[ae] (?:isso|o que|que)|no longer|not (?:\w+ ){1,3}anymore|anymore|changed my mind|forget (?:that|what|about))\b/
const WAS_NOTEBOOK =
  /\b(?:caderno|anotac\w+|anotou|anotad\w+|suas? notas?|notebook|your notes?|you noted)\b/
const NEW_NAME = /\b(?:memoria da ia|sua memoria|ai memory|your memory)\b/
const plain = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

it('opens nothing 0.16.0 kept closed, but by the new name', () => {
  const verbs =
    'apaga apague apagar deleta delete deletar erase esquece esqueça esquecer forget corrige corrija corrigir tira tire tirar remove remova remover correct muda mude mudar troca troque trocar change atualiza atualize atualizar update limpa limpe limpar esvazia exclui exclua excluir clear wipe empty'
  const before = ['', 'pode ', 'quero ', 'can you ', 'oi, ', 'não ', 'ela ']
  const objects = [
    '',
    ' isso',
    ' that',
    ' o anel',
    ' que uso arco',
    ' bow to spear',
    ' gelo por fogo'
  ]
  const places =
    ' do caderno| no caderno| o caderno| das anotações| sua nota| from your notes| in the notebook| o que você anotou| what you noted| da memória| na memória| de memória| from memory| in memory| a memória| minha memória| da memória RAM| da memória da IA| na sua memória| in the AI memory| from your memory| the memory of the AI'
  const after = ['', '?', ', por favor?', ' que uso arco', ': uso arco']
  let asked = 0
  const wider: string[] = []
  for (const verb of verbs.split(' ')) {
    for (const start of before) {
      for (const object of objects) {
        for (const place of places.split('|')) {
          for (const end of after) {
            const message = `${start}${verb}${object}${place}${end}`
            const own = plain(message)
            if (!opensTheirs(message)) {
              continue
            }
            asked += 1
            const was = WAS_NOTEBOOK.test(own) && (WAS_CHANGE.test(own) || WAS_NO_LONGER.test(own))
            if (!was && !NEW_NAME.test(own) && !own.includes('memory of the ai')) {
              wider.push(message)
            }
          }
        }
      }
    }
  }
  expect(wider).toEqual([])
  expect(asked).toBeGreaterThan(1_000)
})
