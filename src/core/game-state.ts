import { EntityState, MobileId } from './entity';
import { DynamicLayer } from './layer';
import { Level, LevelData } from './level';
import { Point, vequal } from './lib/point';
import { Brect } from './lib/types';
import { Facing, Item, PlayerSprite } from './types';

export type Combo = undefined | { t: 'combo', dir: Point, rep: number };

export type Player = {
  dead: boolean,
  oxygen: number,
  animState: PlayerSprite,
  flipState: Facing,
  pos: Point,
  combo: Combo,
  prevPos: Point,
  posOffset?: Point, // undefined in all non-animated GameStates
  impetus: Point,
};

export type Inventory = Partial<Record<Item, number>>;

// XXX may want to move other stuff into level state
export type GameState = {
  player: Player,
  currentLevelState: Level,
  levels: Record<string, LevelData>,
  currentLevel: string,
  inventory: Inventory,
  lastSave: Point,
  time: number,
}

export const init_player: Player = {
  oxygen: 0,
  dead: false,
  pos: { x: 0, y: 0 },
  combo: undefined,
  prevPos: { x: 0, y: 0 },
  animState: 'player',
  flipState: 'right',
  impetus: { x: 0, y: 0 },
};

export function getCurrentLevel(state: GameState): Level {
  return state.currentLevelState;
}

export function getCurrentLevelData(state: GameState): LevelData {
  return state.levels[state.currentLevel];
}

export function getBoundRect(state: GameState): Brect {
  return getCurrentLevelData(state).boundRect;
}

export function getInitOverlay(state: GameState): DynamicLayer {
  return getCurrentLevelData(state).initOverlay;
}

export function getOverlay(state: GameState): DynamicLayer {
  return getCurrentLevel(state).overlay;
}

export function getMobileById(state: GameState, id: MobileId): EntityState | undefined {
  return state.currentLevelState.entities.find(x => x.id == id);
}

export function computeCombo(c: Combo, motion: Point): Combo {
  if (c == undefined) {
    return { t: 'combo', dir: motion, rep: 1 };
  }
  if (vequal(c.dir, motion)) {
    return { t: 'combo', dir: motion, rep: c.rep + 1 };
  }
  else {
    return { t: 'combo', dir: motion, rep: 1 };
  }
}
