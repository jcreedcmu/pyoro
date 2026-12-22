import { produce } from 'immer';
import { deleteMobile, resetRoom, setCurrentLevel, setMobileById, elapseTimeBasedItems, adjustOxygen } from './game-state-access';
import { emptyTile, putDynamicTile, putTileInDynamicLayer, tileEq } from './layer';
import { vsub } from './lib/point';
import { itemTimeLimit } from './model-utils';
import { GameState, getCurrentLevel, getCurrentLevelData, getMobileById, getOverlay, computeCombo } from './game-state';
import { dynamicTileOfGameState, tileOfGameState } from './board';
import { GameAnimation } from './animation-types';

function removeObstructions(state: GameState): GameState {
  const dyntile = dynamicTileOfGameState(state, state.player.pos);
  const tile = tileOfGameState(state, state.player.pos);
  if (dyntile.t == 'bus_block' && tile.t == 'bus_block' && tile.on == true) {
    const newTile = produce(dyntile, t => { t.invert = !dyntile.invert; });
    return produce(state, s => {
      putDynamicTile(getOverlay(s), state.player.pos, newTile);
    });
  }
  return state;
}

/**
 * Apply the effect of one animation to the game state.
 */
export function applyGameAnimation(a: GameAnimation, state: GameState): GameState {
  switch (a.t) {
    case 'PlayerAnimation': {
      const { pos, animState, impetus, flipState, dead } = a;
      return produce(state, s => {
        s.time++;
        s.player.dead = state.player.dead || dead;
        s.player.animState = animState;
        s.player.flipState = flipState;
        s.player.impetus = impetus;
        s.player.pos = pos;
        s.player.prevPos = state.player.pos;
        s.player.combo = computeCombo(state.player.combo, vsub(pos, state.player.pos));
      });
    }
    case 'MeltAnimation':
      return produce(state, s => {
        putTileInDynamicLayer(getOverlay(s), a.pos, emptyTile());
      });
    case 'ResetAnimation':
      return resetRoom(state);
    case 'SavePointChangeAnimation':
      return produce(state, s => {
        s.lastSave = a.pos;
      });
    case 'ItemGetAnimation': {
      const itl = itemTimeLimit(a.item);
      if (itl != undefined) {
        return produce(state, s => {
          s.inventory[a.item] = Math.max(itl, s.inventory[a.item] ?? 0);
          putTileInDynamicLayer(getOverlay(s), a.pos, emptyTile());
        });
      }
      else {
        return produce(state, s => {
          s.inventory[a.item] = (s.inventory[a.item] ?? 0) + 1;
          putTileInDynamicLayer(getOverlay(s), a.pos, emptyTile());
        });
      }
    }
    case 'SpendCoinAnimation':
      return produce(state, s => {
        putTileInDynamicLayer(getOverlay(s), a.pos, emptyTile());
        if (s.inventory.coin == undefined || s.inventory.coin == 0) {
          throw new Error("Trying to spend coins we don't have");
        }
        s.inventory.coin--;
      });
    case 'ButtonToggleAnimation':
      return produce(state, s => {
        putTileInDynamicLayer(getOverlay(s), a.pos, tileEq(tileOfGameState(s, a.pos), { t: 'button_on' }) ? { t: 'button_off' } : { t: 'button_on' });
      });
    case 'BusButtonToggleAnimation': {
      const oldBusState = getCurrentLevel(state).busState[a.bus];
      return produce(state, s => {
        getCurrentLevel(s).busState[a.bus] = !oldBusState;
      });
    }
    case 'ChangeLevelAnimation': {
      const newLevelState = setCurrentLevel(state, a.newLevel);
      const newBusState = getCurrentLevelData(newLevelState).busState;
      return produce(newLevelState, s => {
        getCurrentLevel(s).busState = newBusState;
        s.player.pos = a.newPosition;
        s.lastSave = a.newPosition;
        s.player.combo = undefined;
      });
    }
    case 'EntityAnimation': {
      const entity = getMobileById(state, a.id);
      if (entity == undefined) {
        console.error(`entity with id ${a.id} not found`);
        return state;
      }
      return setMobileById(state, a.id, produce(entity, e => {
        e.pos = a.newEntity.pos;
        e.impetus = a.newEntity.impetus;
      }));
    }
    case 'EntityDeathAnimation':
      return deleteMobile(state, a.id);
    case 'EarlyGenericMoveAnimation':
      return elapseTimeBasedItems(adjustOxygen(state));
    case 'LateGenericMoveAnimation':
      return removeObstructions(state);
  }
}

/**
 * Apply the effects of a list of animations to the game state, in order.
 */
export function renderGameAnims(anims: GameAnimation[], s: GameState): GameState {
  anims.forEach(anim => {
    s = applyGameAnimation(anim, s);
  });
  return s;
}
