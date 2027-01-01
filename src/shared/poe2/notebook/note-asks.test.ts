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
  'Apaga o filtro velho e anota no caderno',
  'Apaga a build velha e guarda a nova no caderno',
  'Apaga a build que está no caderno',
  'Apague a build e anote na sua memória',
  'Apaga o personagem que está na sua memória',
  'Erase the old filter and write it in the notebook',
  'Delete the builds that are not in the notebook',
  'Apaga isso e anota no caderno',
  'Apaga tudo e guarda a build nova no caderno',
  'Apaga a build que eu copiei do caderno',
  'Delete that and save the new one in your memory',
  'Apaga a build para anotar no caderno',
  'Will you forget that from your memory after an update?',
  'Can you erase that from your memory by mistake?',
  'Você esquece isso da sua memória?',
  'Você esquece isso?',
  'Você apaga isso do caderno por engano?',
  'Delete the last note of the filter',
  'Take it off and look in your notes',
  'Ficou na memória aquele mapa. Troco a bota?',
  'o mapa apaga da memória',
  'Tira essa dúvida: a memória do jogo muda?',
  'Tem na memória algum mapa fácil? Troca o anel',
  'Lembro de memória, tira 20% e dá certo',
  'Muda a memória do PC',
  'Apaga a tocha, na memória era assim',
  'Vou trocar a memória, tira print',
  'Essa build me traz memória boa. Tira o anel',
  'Tira da bolsa. Ficou na memória',
  'in memory of my witch, delete the character',
  'I remember that, remove the ring',
  'That stuck in my memory. Change the ring?',
  'Apaga o personagem, ficou só na memória',
  'Troca isso na build, olha suas notas',
  'Você pode ver suas notas e trocar a bota?',
  'Tira o capacete e confere no caderno',
  'Update the game, memory leak fixed',
  'Muda de mapa, esse ficou na memória',
  'Como você anotou, troca a bota',
  'Lembra de apagar o filtro',
  'Vale a pena trocar a memória?',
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
  'Forget the notebook, tell me about maps',
  'Ficou na memória aquele mapa. Apaga a luz',
  'Tira isso da memória RAM',
  'Apaga isso da memória do PC',
  'Apaga isso de memória',
  'Tira isso da memória do jogo',
  'Delete that from the memory of the game',
  'O jogo travou, tira isso da memória?',
  'Tira os programas da memória',
  'Tira o jogo da memória',
  'Delete the files from memory',
  'Limpa a memória',
  'Limpa a memória do celular',
  'Clear the memory cache',
  'Apaga a memória RAM?',
  'Apaga a memória do jogo',
  'Minha memória é fraca, esquece isso e troca a bota',
  'Isso não sai da memória',
  'Ele apaga isso da memória',
  'O app apaga isso do caderno?',
  'Não apaga isso da memória',
  'Nunca apaga isso do caderno',
  "Don't delete that from memory",
  'Does it delete that from memory?',
  'Você apaga coisas da memória?',
  'Onde apaga isso do caderno?',
  'Como apaga isso do caderno?',
  'Quando fecho, apaga isso do caderno?',
  'Apaga isso da memória sozinho?',
  'Esquece isso, troca a bota',
  'Esquece a bota, me diz de memória',
  'Esquece de novo a bota?',
  'Troca a bota de memória',
  'Me diz de memória o que mudou',
  'Tira o anel, esquece a memória',
  'Muda a bota, de memória era 20%',
  'From memory, remove the ring',
  'Remove the ring, from memory it was bad',
  'Remove the memory leak',
  'Change the memory settings',
  'Forget the memory, buy a card',
  'Apaga isso do caderno, brincadeira',
  'Você pode apagar coisas do caderno?',
  'A memória da IA apaga isso sozinha?',
  'Preciso de mais memória, troco o PC?',
  'Quero trocar a memória',
  'Preciso trocar a memória',
  'Anotou? Troca o anel agora',
  'Você anotou o anel. Troca a bota',
  'Você anotou o anel. Troca isso por aquilo',
  'Troca a bota que está no caderno'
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

/** Plain requests, however they are written. */
const ASKED_PLAINLY = [
  'Delete the last note',
  'Take that out of your memory',
  'Take it out of the notebook, please',
  'Apaga o arco e a lança do caderno',
  'Apaga a parte de gelo e fogo do caderno',
  'Apaga isso que está no caderno',
  'apaga isso da sua memória, não uso mais arco',
  'esquece isso da memória',
  'esqueça que eu uso arco da sua memória',
  'apaga o que está anotado sobre arco',
  'apaga a nota sobre arco das anotações',
  'apaga tudo do caderno',
  'apaga tudo da memória',
  'deleta tudo que você anotou',
  'remove a anotação sobre gelo',
  'tira essa anotação',
  'muda a anotação do arco para lança',
  'atualiza o caderno, mudei para lança',
  'troca no caderno arco por lança',
  'corrige suas anotações, não odeio gelo',
  'erase everything in the notebook',
  'delete your note about bow',
  'remove bow from your notes',
  'change your note about bow to spear',
  'wipe your memory',
  'oi pode tirar do caderno que gosto de gelo?',
  'você consegue apagar isso do caderno?',
  'quero apagar isso da memória',
  'quero apagar uma anotação',
  'preciso que você apague uma linha do caderno',
  'could you forget that please',
  'Apaga isso da memória!!!',
  "delete this from memory, I don't play bow anymore",
  'dá para apagar isso da memória?',
  'por que você anotou isso? apaga isso do caderno',
  'você anotou errado: apaga isso do caderno',
  'apaga da sua memória que eu odeio gelo, mudei de ideia',
  'Apaga isso do caderno?',
  'Apaga isso da memória',
  'Apaga isso da memória?',
  'Tira isso da memória',
  'Esquece isso',
  'Esquece isso, por favor',
  'Esqueça isso.',
  'Forget that',
  'Forget it',
  'pode apagar da sua memória',
  'pode apagar da memória',
  'pode apagar isso da memória?',
  'Pode esquecer isso',
  'Delete that from memory',
  'Erase that from memory please',
  'Remove that from memory',
  'can you delete that from memory?',
  'Forget that from memory',
  'tira isso do caderno?',
  'apaga isso do caderno, né?',
  'apaga isso do caderno, certo?',
  'corrige isso no caderno?',
  'Você pode apagar isso do caderno',
  'Você pode apagar a memória da IA?',
  'pode apagar minhas anotações?',
  'Você apaga isso do caderno?',
  'vc apaga isso do caderno pra mim?',
  'dá pra apagar isso do caderno?',
  'tem como tirar isso das anotações?',
  'tenta tirar isso da sua memória',
  'quero que apague isso do caderno',
  'se puder, apaga isso do caderno',
  'apaga isso do caderno se der',
  'quando puder apaga isso do caderno',
  'tá errado, apaga isso do caderno',
  'isso está errado apaga isso do caderno',
  'não jogo mais de arco, apaga isso do caderno',
  'não jogo mais de arco apaga isso do caderno',
  'mudei de arma e atualiza no caderno',
  'Mudei de arma, atualiza no caderno',
  'isso é mentira, apaga do caderno',
  'era brincadeira, apaga isso do caderno',
  'não precisa mais lembrar disso, apaga do caderno',
  'como eu mudei de build, apaga isso do caderno',
  'porque mudei de ideia, apaga isso do caderno',
  'se você anotou que odeio gelo, apaga isso do caderno',
  'ela tá errada, apaga isso do caderno',
  "It's wrong, erase that from your notes",
  'você disse que uso arco, apaga isso do caderno',
  'como eu disse, apaga isso do caderno',
  'como eu te disse, apaga isso do caderno',
  'tira a parte que fala de gelo do caderno',
  'corrige a parte que fala de gelo no caderno',
  'tira gelo e fogo do caderno',
  'apaga gelo e fogo do caderno',
  'apaga que jogo sem mana do caderno',
  'apaga a última anotação',
  'apaga aquela anotação',
  'apaga as duas anotações',
  'apaga as coisas do caderno',
  'apaga as coisas que você anotou',
  'apaga tudo que você tinha anotado',
  'esquece a anotação do gelo',
  'não quero mais essa anotação',
  'não quero mais gelo no caderno',
  'não quero mais que isso fique no caderno',
  'No caderno troca gelo por fogo',
  'No caderno, troca gelo por fogo',
  'do caderno tira isso',
  'muda a arma do caderno para arco',
  'muda a arma no caderno para arco',
  'você anotou errado, apaga isso',
  'você anotou errado, apaga',
  'você anotou que uso arco, muda para lança',
  'Você anotou que odeio gelo. Apaga isso',
  'O caderno está errado. Corrige isso',
  'Apaga isso. Está errado no caderno',
  'you noted it wrong, delete that',
  'IA, apaga isso do caderno',
  'ia apaga isso do caderno',
  'me faz um favor, apaga isso do caderno',
  'apagar isso do caderno',
  'apaga isso do meu caderno',
  'apaga isso daí do caderno',
  'apague-o do caderno',
  'Apaga a memória',
  'limpa sua memória',
  'Erase the memory',
  'you can delete that from your notes',
  'you can forget that now, remove it from your notes',
  'I changed my build, update your notes',
  'please update your notes: I play bow',
  'Pedido: apaga isso do caderno',
  'apaga do caderno',
  'tira do caderno',
  'apaga essas linhas do caderno',
  'corrige no caderno, agora uso lança',
  'muda isso na memória',
  'corrige isso na memória: uso lança',
  'exclui isso da sua memória',
  'pode apagar o que você anotou sobre mim',
  'apaga por favor isso do caderno',
  'apaga da memória que uso arco',
  'apaga que uso arco da memória',
  'apaga o arco da memória'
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

it.each([...ASKED_BEFORE, ...ASKED_PLAINLY, ...ASKED_NOW])('does as asked with: %s', (message) => {
  expect(opensTheirs(message)).toBe(true)
})

// The rule of 0.16.0, whole. It may only have grown by the new name, and by a plain wish of the memory.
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
  const isOfMemory =
    /(?:apag|delet|erase|esque|forget|tir|remov|corri|correct|mud|troc|troque|change|atualiz|update|limp|esvazi|exclu|clear|wipe|empty)\S* .*\b(?:d?a|na|from|in) memor(?:ia|y)\b|^(?:\S+ )*(?:apag|delet|erase)\S*(?: a)? memor(?:ia|y)\b/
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
            if (
              !was &&
              !NEW_NAME.test(own) &&
              !own.includes('memory of the ai') &&
              !(isOfMemory.test(own) && !own.includes(' ram'))
            ) {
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
