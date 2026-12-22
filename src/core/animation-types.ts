import { EntityState, MobileId } from './entity';
import { Point } from './lib/point';
import { PhysicsEntityState } from './physics';
import { Bus, Facing, Item, PlayerSprite } from './types';

/**
 * An `Animation` is the type of all changes to the game state that
 * result from player actions, together with enough information that
 * we can render them as animations.
 */
export type Animation =
  {
    t: 'PlayerAnimation',
    pos: Point,
    animState: PlayerSprite,
    impetus: Point,
    flipState: Facing,
    dead: boolean
  }
  | { t: 'ViewPortAnimation', dpos_in_world: Point }
  | { t: 'MeltAnimation', pos: Point }
  | { t: 'SavePointChangeAnimation', pos: Point }
  | { t: 'ItemGetAnimation', pos: Point, item: Item }
  | { t: 'ResetAnimation' }
  | { t: 'RecenterAnimation' }
  | { t: 'SpendCoinAnimation', pos: Point }
  | { t: 'ButtonToggleAnimation', pos: Point }
  | { t: 'BusButtonToggleAnimation', bus: Bus }
  | { t: 'ChangeLevelAnimation', oldLevel: string, newLevel: string, newPosition: Point }
  | {
    t: 'EntityAnimation',
    id: MobileId,
    oldEntity: EntityState,
    newEntity: PhysicsEntityState,
  }
  | {
    t: 'EntityDeathAnimation',
    id: MobileId,
    oldEntity: EntityState,
  }
  | { t: 'EarlyGenericMoveAnimation' } // this runs on every move
  | { t: 'LateGenericMoveAnimation' } // this runs on every move
  ;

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
