import type { PlayingTree } from '../../../../shared/poe2/windows/playing'

/** Nobody told how many points the person has, and the build on the screen is the finished one: its
 *  points are not theirs. Asking is honest; saying that the build is complete is not. */
export const isCountToAsk = ({ estimated, ahead }: PlayingTree): boolean =>
  estimated && ahead.length === 0
