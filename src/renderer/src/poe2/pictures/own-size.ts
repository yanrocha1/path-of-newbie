/** A picture of the game is small: larger than it is, it only gets blurred. Whatever room a screen gives
 *  it, it is drawn no larger than its own size, in the middle. On the picture itself, so that no sheet
 *  stretches it. */
export const OWN_SIZE = { objectFit: 'scale-down' } as const
