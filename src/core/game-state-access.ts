import { produce } from 'immer';
import { EntityState, MobileId } from './entity';
import { DynamicLayer } from './layer';
import { LevelData, mkLevel } from './level';
import { Point } from './lib/point';
import { isUnbreathable, itemTimeLimit } from './model-utils';
import { GameState, init_player } from './game-state';
import { Item } from './types';
import { tileOfGameState } from './board';

export function setOverlay(state: GameState, overlay: DynamicLayer): GameState {
  return produce(state, s => { s.level.overlay = overlay; });
}

/**
 * Resets the current room's state. This can be somewhat subtle,
 * since if there's elements that have changed that we want to
 * consider "monotonic progress forward" we don't want to reset them.
 * My point of reference for that concept is how Isles of
 * Sea and Sky. This is discussed a little in DESIGN.md.
 */
export function resetRoom(state: GameState): GameState {
  const newLevelState = mkLevel(state.levelData)
  state = setOverlay(state, { tiles: {} });

  const last_save = state.lastSave;
  const newPlayer = produce(init_player, p => {
    p.pos = last_save;
  });
  return produce(state, s => {
    s.inventory = {};
    s.level = newLevelState;
    s.player = newPlayer;
    s.time = 0;
  });
}

export function setMobileById(state: GameState, id: MobileId, es: EntityState): GameState {
  const ix = state.level.entities.findIndex(x => x.id == id);
  if (ix == -1) {
    console.error(`entity with id ${id} not found`);
    return state;
  }
  return produce(state, s => {
    s.level.entities[ix] = es;
  });
}

export function deleteMobile(state: GameState, id: MobileId): GameState {
  const ix = state.level.entities.findIndex(x => x.id == id);
  if (ix == -1) {
    console.error(`entity with id ${id} not found`);
    return state;
  }
  return produce(state, s => {
    s.level.entities.splice(ix, 1);
  });
}

export function elapseTimeBasedItems(state: GameState): GameState {
  const ks = Object.keys(state.inventory);
  return produce(state, s => {
    for (const k of ks as Item[]) {
      if (itemTimeLimit(k) != undefined)
        s.inventory[k] = Math.max(0, (state.inventory[k] ?? 0) - 1);
    }
  });
}

export function adjustOxygen(state: GameState): GameState {
  const player = state.player;
  const tile = tileOfGameState(state, player.pos);
  if (isUnbreathable(tile)) {
    state = produce(state, s => { s.player.oxygen--; });
  }
  else {
    state = produce(state, s => { s.player.oxygen = 0; });
  }
  if (state.player.oxygen < -5) {
    state = produce(state, s => { s.player.dead = true; });
  }
  return state;
}

/**
 * Enter a level, placing the player at `pos`. The inventory starts
 * empty; the player otherwise keeps their state.
 */
export function enterLevel(state: GameState, levelData: LevelData, pos: Point): GameState {
  const level = mkLevel(levelData);
  return produce(state, s => {
    s.level = level;
    s.levelData = levelData;
    s.player.pos = pos;
    s.player.combo = undefined;
    s.lastSave = pos;
    s.inventory = {};
  });
}
