import { EntityState, MobileId } from './entity';
import { Point } from './lib/point';
import { PhysicsEntityState } from './physics';
import { Bus, Facing, Item, PlayerSprite } from './types';

/**
 * A `GameAnimation` is the type of all changes to the game state that
 * result from player actions, together with enough information that
 * we can render them as animations.
 */
export type GameAnimation =
  {
    t: 'PlayerAnimation',
    pos: Point,
    animState: PlayerSprite,
    impetus: Point,
    flipState: Facing,
    dead: boolean
  }
  | { t: 'MeltAnimation', pos: Point }
  | { t: 'SavePointChangeAnimation', pos: Point }
  | { t: 'ItemGetAnimation', pos: Point, item: Item }
  | { t: 'ResetAnimation' }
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
