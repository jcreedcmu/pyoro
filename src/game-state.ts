import { Level, LevelData } from './level';
import { Point } from './lib/point';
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
