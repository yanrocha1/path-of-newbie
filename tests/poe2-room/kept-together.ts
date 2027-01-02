type Kept = { readonly where: string; readonly why: string }

/** Buttons that are close on purpose, with the reason. Everything else keeps the distances of the theme. */
export const KEPT_TOGETHER: readonly Kept[] = [
  { where: '.choices', why: 'One choice in one frame: only one of its parts is on.' },
  {
    where: '.pl-map',
    why: 'The numbers sit on the points of the drawing, wherever the tree has them.'
  },
  {
    where: '.po-skills',
    why: 'A skill and its supports are one list to read: each only opens its hint.'
  },
  {
    where: '.status-notice:has(.phase-change)',
    why: 'Its one button stays in front of the list, which scrolls below it.'
  }
]

/** Not boxes with words in them. */
export const MARKS: readonly Kept[] = [
  { where: '.class-art, .setup-art', why: 'The painting is behind the words, not beside them.' },
  {
    where: '.pl-spot, mark, .check-band > strong',
    why: 'A number in its circle.'
  },
  { where: '.lv-traveller', why: 'The painting of who walks, over the road and never pressed.' },
  { where: '.po-piece-mark', why: 'A label of one word, over the drawing of the piece.' },
  {
    where: '.wn-cell[data-verdict="first"] .wn-words > b',
    why: 'A label of two words: the one piece to change first.'
  },
  { where: '.poe2-tip', why: 'The name of a symbol, over whatever is beside it.' },
  { where: '.example-tag, .gem em, [data-slot="badge"]', why: 'A label of one or two words.' },
  { where: '.point-label', why: 'The name of one point of the tree, in one line, as a label.' },
  { where: '.pretend-game', why: 'The game, which the answer is over on purpose.' },
  {
    where: '[data-native-chat-find-bar]',
    why: 'The search is over the messages, which scroll below it.'
  },
  { where: 'kbd', why: 'A key of the keyboard, as it is drawn on it.' },
  { where: '.pl-fix > em', why: 'The darkness of the page behind the word, over the painting.' },
  {
    where: '.shell-top, .tab-band, .chat-list, .po-bar',
    why: 'The parts of the window itself: they touch, with one line between them.'
  }
]
