import { GameState, getBoundRect, getCurrentLevel, getInitOverlay, getOverlay, Player } from './game-state';
import { dynamicTileOfStack, LayerStack, tileOfStack, TileResolutionContext } from './layer';
import { Point } from './lib/point';
import { DynamicTile, Tile } from './types';

export type Board = {
  player: Player,
  trc: TileResolutionContext,
};

function layerStackOfState(s: GameState): LayerStack {
  return {
    t: 'overlay',
    top: getOverlay(s),
    rest: { t: 'base', layer: getInitOverlay(s) }
  };
}

export function boardOfState(s: GameState): Board {
  return {
    player: s.player,
    trc: {
      busState: getCurrentLevel(s).busState,
      layerStack: layerStackOfState(s),
      time: s.time,
      playerPos: s.player.pos,
      playerPrevPos: s.player.prevPos,
      boundRect: getBoundRect(s),
    }
  };
}

export function tileOfGameState(s: GameState, p: Point, viewIntent?: boolean): Tile {
  const { player, trc } = boardOfState(s);
  return tileOfStack(trc.layerStack, p, trc, viewIntent);
}

export function dynamicTileOfGameState(s: GameState, p: Point): DynamicTile {
  const { player, trc } = boardOfState(s);
  return dynamicTileOfStack(trc.layerStack, p);
}
