import { GameAnimation } from './core/animation-types';
import { Point } from './core/lib/point';

/** An animation that affects only the interface, not the game state. */
export type IfaceOnlyAnimation =
  | { t: 'ViewPortAnimation', dpos_in_world: Point }
  | { t: 'RecenterAnimation' }
  ;

/**
 * A change of the level being played. The UI produces one when core
 * reports an `ExitLevelAnimation`.
 */
export type ChangeLevelAnimation =
  { t: 'ChangeLevelAnimation', newLevel: string, newPosition: Point };

/** Any animation the UI presents. */
export type Animation = GameAnimation | IfaceOnlyAnimation | ChangeLevelAnimation;

export function isGameAnimation(a: Animation): a is GameAnimation {
  return a.t != 'ViewPortAnimation' && a.t != 'RecenterAnimation' && a.t != 'ChangeLevelAnimation';
}

/**
 * An `Animator` is a list of animations (which are meant to run concurrently)
 * together with the duration that the whole group takes.
 * **WEIRD**: Why store this duration as a separate value? Isn't it just
 * the max of the individual animation's durations?
 */
export type Animator = {
  dur: number, // duration in frames

  anims: Animation[],
}
