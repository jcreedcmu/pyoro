import { produce } from 'immer';
import { enterLevel } from './core/game-state-access';
import { GameState, getBoundRect } from './core/game-state';
import { isEmptyTile, pointMapEntries, putDynamicTile } from './core/layer';
import { emptyLevelData, LevelData, mkLevel } from './core/level';
import { Point } from './core/lib/point';
import { boundBrect, pointInBrect } from './core/util';
import { MainState } from './state';

/**
 * All levels, with the level being played taken from the game state,
 * which holds its up-to-date data.
 */
export function allLevelsOf(s: MainState): Record<string, LevelData> {
  return { ...s.levels, [s.currentLevel]: s.game.levelData };
}

/** The data of the named level, or an empty level if there is none. */
export function levelDataOf(s: MainState, name: string): LevelData {
  return allLevelsOf(s)[name] ?? emptyLevelData();
}

/**
 * Change which level is being played, placing the player at `pos`.
 * Creates the level if it doesn't exist.
 */
export function changeLevel(s: MainState, name: string, pos: Point): MainState {
  const levelData = levelDataOf(s, name);
  const levels = { ...allLevelsOf(s), [name]: levelData };
  return produce(s, s => {
    s.levels = levels;
    s.currentLevel = name;
    s.game = enterLevel(s.game, levelData, pos);
  });
}

/**
 * Change which level is being played, placing the player at the
 * level's start position.
 */
export function setCurrentLevel(s: MainState, name: string): MainState {
  return changeLevel(s, name, levelDataOf(s, name).playerStart);
}

/**
 * Where a player coming from the current level through a door arrives
 * in level `newLevel`: the door there that leads back.
 */
export function findReciprocalDoor(s: MainState, newLevel: string): Point {
  const destTiles = pointMapEntries(levelDataOf(s, newLevel).initOverlay);
  const reciprocalDoor = destTiles.find(({ value }) =>
    value.t == 'door' && value.destinationLevel == s.currentLevel);
  if (reciprocalDoor == undefined) {
    console.error(`couldn't find reciprocal door`);
    return { x: 0, y: 0 };
  }
  return reciprocalDoor.loc;
}

/**
 * Imperatively update the bounding rect of the current level to include p.
 * This is an idempotent operation.
 */
export function expandBoundRect(state: GameState, p: Point): void {
  const brect = getBoundRect(state);
  if (!pointInBrect(p, brect)) {
    state.levelData.boundRect = boundBrect([brect.min, brect.max, p]);
  }
}

// Undefined behavior if dst is a level that already exists. The UI
// should prevent that.
export function renameLevel(s: MainState, src: string, dst: string): MainState {
  // Handle trivial nonrenaming case
  if (src == dst) return s;

  const levels = produce(allLevelsOf(s), levels => {
    // rewrite all doors that lead to src
    for (const ld of Object.values(levels)) {
      for (const e of pointMapEntries(ld.initOverlay)) {
        if (e.value.t == 'door' && e.value.destinationLevel == src) {
          putDynamicTile(ld.initOverlay, e.loc, { t: 'door', destinationLevel: dst });
        }
      }
    }
    // swing entire level over to new name
    levels[dst] = levels[src];
    delete levels[src];
  });

  const renamingCurrent = s.currentLevel == src;
  const currentLevel = renamingCurrent ? dst : s.currentLevel;
  const levelData = levels[currentLevel];
  const level = mkLevel(levelData);
  return produce(s, s => {
    s.levels = levels;
    s.currentLevel = currentLevel;
    s.game.levelData = levelData;
    // Restart the renamed level, as entering it again would.
    if (renamingCurrent)
      s.game.level = level;
  });
}

// Change bounds of current level to be the tightest they can be to
// contain all the tiles of the level.
export function cropLevel(s: MainState): MainState {
  const entries = pointMapEntries(s.game.levelData.initOverlay);
  const newRect = boundBrect(entries.flatMap(({ loc, value }) =>
    isEmptyTile(value) ? [] : [loc])
  );
  return produce(s, s => {
    s.game.levelData.boundRect = newRect;
  });
}
