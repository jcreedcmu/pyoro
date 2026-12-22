import { produce } from 'immer';
import { enterLevel } from './core/game-state-access';
import { GameState, getBoundRect } from './core/game-state';
import { isEmptyTile, pointMapEntries } from './core/layer';
import { emptyLevelData, LevelData, mkLevel } from './core/level';
import { Point } from './core/lib/point';
import { boundBrect, pointInBrect } from './core/util';
import { MainState } from './state';
import { cameraZoomOfWorldFromView, centeredWorldFromView } from './camera';
import { setWorldFromView } from './main-state-access';
import { getFieldTiles, getWorldFromView } from './transforms';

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
 * Change which level is being played, placing the player at the
 * level's start position. Creates the level if it doesn't exist.
 */
export function setCurrentLevel(s: MainState, name: string): MainState {
  const levelData = levelDataOf(s, name);
  const levels = { ...allLevelsOf(s), [name]: levelData };
  return produce(s, s => {
    s.levels = levels;
    s.currentLevel = name;
    s.game = enterLevel(s.game, levelData, levelData.playerStart);
  });
}

/**
 * Start playing a level chosen from the level select: enter it, clear
 * the fade from completing the previous level, and center the view on
 * the player.
 */
export function startLevel(s: MainState, name: string): MainState {
  s = setCurrentLevel(s, name);
  const iface = s.iface;
  const zoom = cameraZoomOfWorldFromView(getWorldFromView(iface));
  const world_from_view = centeredWorldFromView(s.game.player.pos, zoom, getFieldTiles(iface.vd));
  return produce(s, s => {
    s.iface = setWorldFromView(iface, world_from_view);
    s.iface.blackout = 0;
    s.anim = null;
  });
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
