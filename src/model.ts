import { produce } from 'immer';
import { applyIfaceAnimation, uiDuration } from './animation';
import { cameraZoomOfWorldFromView } from './camera';
import { editTiles, rotateTile, tools } from './constants';
import { expandBoundRect, findReciprocalDoor } from './levels';
import { setWorldFromView } from './main-state-access';
import { DynamicLayer, dynamicOfTile, emptyTile, isEmptyTile, putDynamicTile, removeDynamicTile } from './core/layer';
import { LevelData } from './core/level';
import { Point, vm2, vsub } from './core/lib/point';
import { apply, composen, inverse, translate } from './lib/se2';
import { IfaceState, MainState, ModifyPanelState, ToolState } from "./state";
import { GameState, getCurrentLevelData, getInitOverlay, getOverlay } from "./core/game-state";
import { getCanvasFromView, getFieldTiles, getWorldFromView, getWorldFromViewTiles } from './transforms';
import { DynamicTile, Tile } from './core/types';
import { Move, Tool } from './types';
import { mapValues, max } from './core/util';
import { dynamicTileOfGameState, tileOfGameState } from './core/board';
import { Animator, IfaceOnlyAnimation, Animation, ChangeLevelAnimation } from './animation-types';
import { ViewData, WidgetPoint } from './view-data';
import { animateGameMove } from './core/move';

export function tileOfState(s: MainState, p: Point, viewIntent?: boolean): Tile {
  return tileOfGameState(s.game, p, viewIntent);
}

export function dynamicTileOfState(s: MainState, p: Point): DynamicTile {
  return dynamicTileOfGameState(s.game, p);
}

export function _putTileInGameStateInitOverlay(s: GameState, p: Point, t: DynamicTile): GameState {
  return produce(s, s => {
    putDynamicTile(getInitOverlay(s), p, t);
    removeDynamicTile(getOverlay(s), p);
    expandBoundRect(s, p);
  });
}

export function _putTileInInitOverlay(s: MainState, p: Point, t: DynamicTile): MainState {
  return produce(s, s => {
    s.game = _putTileInGameStateInitOverlay(s.game, p, t);
  });
}

/** How close to the edge of the field the player may get, in view tiles. */
const VIEWPORT_MARGIN = 1;

/** The smallest camera correction worth animating, in world tiles. */
const MIN_VIEWPORT_SCROLL = 1;

/**
 * How far the camera must move along one axis to bring `x`, the
 * player's position in view tiles, back within `VIEWPORT_MARGIN` of the
 * edge of the field. Zero when the player is already clear of it.
 *
 * Any correction at all moves a whole world tile, so that walking into
 * the edge of the field scrolls by a tile the way it always has, rather
 * than by the sliver that would strictly suffice. Larger corrections
 * are reported in full, which is what brings the player back after the
 * view has been panned away by a gesture.
 */
function viewPortCorrection(x: number, numTiles: number, zoom: number): number {
  if (x >= numTiles - VIEWPORT_MARGIN)
    return Math.max((x - (numTiles - VIEWPORT_MARGIN)) / zoom, MIN_VIEWPORT_SCROLL);
  if (x < VIEWPORT_MARGIN)
    return Math.min((x - VIEWPORT_MARGIN) / zoom, -MIN_VIEWPORT_SCROLL);
  return 0;
}

/**
 * Suppose the player is moving to `p_in_world`. Return some appropriate animations
 * for sufficiently recentering the player in the viewport.
 */
export function animateViewPort(s: MainState, move: Move, p_in_world: Point | undefined): IfaceOnlyAnimation[] {
  if (p_in_world === undefined)
    return [];
  const p_in_viewTiles = apply(inverse(getWorldFromViewTiles(s.iface)), p_in_world);
  const zoom = cameraZoomOfWorldFromView(getWorldFromView(s.iface));
  const dpos_in_world = vm2(p_in_viewTiles, getFieldTiles(s.iface.vd),
    (x, ft) => viewPortCorrection(x, ft, zoom));
  if (dpos_in_world.x == 0 && dpos_in_world.y == 0)
    return [];
  return [{ t: 'ViewPortAnimation', dpos_in_world }];
}

function hasNextPos(anim: Animation): Point | undefined {
  switch (anim.t) {
    case 'PlayerAnimation': return anim.pos;
    case 'ItemGetAnimation': return anim.pos;
    case 'SavePointChangeAnimation': return anim.pos;
    default:
      return undefined;
  }
}

export function renderIfaceAnims(anims: Animation[], fr: number | 'complete', s: MainState): IfaceState {
  anims.forEach(anim => {
    s = produce(s, s => { s.iface = applyIfaceAnimation(anim, s, fr) });
  });
  return s.iface;
}

/**
 * Compute what a move does, including interface operations.
 */
export function animateMove(state: GameState, move: Move): Animation[] {
  if (move == 'reset' || state.player.dead)
    return [{ t: 'ResetAnimation' }];
  if (move == 'recenter')
    return [{ t: 'RecenterAnimation' }];
  return animateGameMove(state, move);
}

/**
 * When core reports that the player exits the level, the change to
 * the level the door leads to.
 */
function animateLevelChange(s: MainState, anims: Animation[]): ChangeLevelAnimation[] {
  return anims.flatMap(a => a.t == 'ExitLevelAnimation'
    ? [{ t: 'ChangeLevelAnimation', newLevel: a.destinationLevel, newPosition: findReciprocalDoor(s, a.destinationLevel) }]
    : []);
}

export function animator_for_move(s: MainState, move: Move): Animator {
  const animsGame = animateMove(s.game, move);
  // XXX: why are we getting only one nextpos? I observe that ItemGet and SavePointChange animations
  // also have nextPos fields. I assume the reasoning here is that we want to ensure certain salient
  // changes are visible, but if there are multiple such changes and they are too far apart, we might not
  // be able to scroll to show them.
  const nextPos = animsGame.map(hasNextPos).find(x => x !== undefined);
  const animsViewport = animateViewPort(s, move, nextPos);
  const animsLevel = animateLevelChange(s, animsGame);

  const anims = [...animsGame, ...animsViewport, ...animsLevel];
  const dur = max(anims.map(a => uiDuration(a)));

  return { dur, anims };
}

// Just used for editing purposes, whether clicking on the "same" tile
// should erase instead of overwriting.
function similarStaticTiles(ct1: Tile, ct2: Tile): boolean {
  switch (ct1.t) {
    case 'spike': return ct2.t == 'spike';
    default: return ct1.t == ct2.t;
  }
}

// Just used for editing purposes, whether clicking on the "same" tile
// should erase instead of overwriting.
function similarTiles(ct1: DynamicTile, ct2: DynamicTile): boolean {
  switch (ct1.t) {
    case 'static': return ct2.t == 'static' && similarStaticTiles(ct1.tile, ct2.tile);
    case 'timed': return ct2.t == 'timed';
    case 'buttoned': return ct2.t == 'buttoned';
    case 'bus_button': return ct2.t == 'bus_button' && ct1.bus == ct2.bus;
    case 'bus_block': return ct2.t == 'bus_block' && ct1.bus == ct2.bus;
    case 'door': return ct2.t == 'door';
    case 'motion': return ct2.t == 'motion' && ct1.direction == ct2.direction;
  }
}

function defaultDynamicTileToPut(tile: Tile): DynamicTile {
  switch (tile.t) {
    case 'timed_wall': return { t: 'timed', phase: 0, on_for: 1, off_for: 1 };
    case 'buttoned_wall': return { t: 'buttoned', button_source: { x: -1, y: 0 } }; // FIXME, this is a default for testing before I can edit
    case 'bus_block': return { t: 'bus_block', bus: tile.bus, invert: false };
    case 'bus_button': return { t: 'bus_button', bus: tile.bus };
    case 'door': return { t: 'door', destinationLevel: tile.destinationLevel };
    case 'motion_block': return { t: 'motion', direction: tile.direction };
    default: return dynamicOfTile(tile);
  }
}

function determineTileToPut(s: MainState, worldPoint: Point): DynamicTile {
  const newTile = defaultDynamicTileToPut(rotateTile(editTiles[s.iface.editPageIx][s.iface.editTileIx], s.iface.editTileRotation));

  return similarTiles(dynamicTileOfState(s, worldPoint), newTile) ? dynamicOfTile(emptyTile()) : newTile;
}

function determineRightButtonTileToPut(s: MainState, worldPoint: Point): DynamicTile | undefined {
  const oldTile = dynamicTileOfState(s, worldPoint);
  if (oldTile.t == 'bus_block') {
    return produce(oldTile, t => { t.invert = !oldTile.invert });
  }
  else {
    return undefined;
  }
}

export function modifyPanelStateForTile(s: MainState, worldPoint: Point): ModifyPanelState {
  const ct = dynamicTileOfState(s, worldPoint);
  switch (ct.t) {
    case 'static': return { t: 'none' };
    case 'bus_button': return { t: 'none' };
    case 'bus_block': return { t: 'none' };
    case 'motion': return { t: 'none' };
    case 'timed': return {
      t: 'timed',
      off_for: ct.off_for + '',
      on_for: ct.on_for + '',
      phase: ct.phase + '',
    };
    case 'buttoned': return {
      t: 'buttoned',
      x: ct.button_source.x + '',
      y: ct.button_source.y + '',
    }
    case 'door': return {
      t: 'door',
      destinationLevel: ct.destinationLevel,
    }
  }
}

export function handle_world_mousedown(s: MainState, rawPoint: Point, worldPoint: Point, buttons: number): MainState {
  const toolState = s.iface.toolState;
  switch (toolState.t) {
    case 'pencil_tool':
      if (buttons == 2) { // right mouse button means toggle bus state
        const tileToPut = determineRightButtonTileToPut(s, worldPoint);
        if (tileToPut != undefined) {
          return produce(_putTileInInitOverlay(s, worldPoint, tileToPut), s => { s.iface.mouse = { t: 'tileDrag', tile: tileToPut }; });
        }
        else {
          return s;
        }
      }
      else {
        const tileToPut = determineTileToPut(s, worldPoint);
        return produce(_putTileInInitOverlay(s, worldPoint, tileToPut), s => { s.iface.mouse = { t: 'tileDrag', tile: tileToPut }; });
      }
    case 'hand_tool':
      return produce(s, s => { s.iface.mouse = { t: 'panDrag', init: rawPoint, initWorldFromView: getWorldFromView(s.iface) } });
    case 'modify_tool':
      return produce(s, s => {
        s.iface.toolState = { t: 'modify_tool', modifyCell: worldPoint, panelState: modifyPanelStateForTile(s, worldPoint) };
      });
    case 'play_tool':
      return s;
    case 'test_tool':
      return s;
    case 'start_tool':
      return produce(s, s => {
        getCurrentLevelData(s.game).playerStart = worldPoint;
      });
  }
}

export function handle_world_drag(s: MainState, vd: ViewData, p_in_canvas: Point, widgetPoint: WidgetPoint): MainState {
  const mouse = s.iface.mouse;
  switch (mouse.t) {
    case 'tileDrag':
      if (widgetPoint.t == 'World') {
        return _putTileInInitOverlay(s, widgetPoint.p_in_world, mouse.tile);
      }
      else {
        return s;
      }
    case 'panDrag':
      const canvas_from_view = getCanvasFromView(vd);
      const view_from_canvas = inverse(canvas_from_view);
      const canvas_from_new_canvas = translate(vsub(mouse.init, p_in_canvas));
      const newIface = setWorldFromView(s.iface, composen(
        mouse.initWorldFromView,
        view_from_canvas,
        canvas_from_new_canvas,
        canvas_from_view,
      ));
      return produce(s, s => {
        s.iface = newIface;
      });
    default:
      console.error(`inconsistent mouse state: ` +
        `processing drag event but mouse stat isn't "drag". ` +
        `Not sure how this happened?`);
      return s;
  }
}

function initialToolState(t: Tool): ToolState {
  switch (t) {
    case 'pencil_tool': return { t: 'pencil_tool' };
    case 'hand_tool': return { t: 'hand_tool' };
    case 'modify_tool': return { t: 'modify_tool', modifyCell: null, panelState: { t: 'none' } };
    case 'play_tool': return { t: 'play_tool' };
    case 'test_tool': return { t: 'test_tool', testToolState: { testIx: 0, testTime: 0 } };
    case 'start_tool': return { t: 'start_tool' };
  }
}

export function handle_toolbar_mousedown(s: MainState, p: Point, buttons: number): MainState {
  const editPage = editTiles[s.iface.editPageIx];
  if (p.y == 0) {
    if (buttons == 2) { // right mouse button means toggle bus state
      const tile = editPage[p.x];
      if (tile.t == 'bus_block' || tile.t == 'bus_button') {
        const bus = tile.bus;
        const oldBusState = getCurrentLevelData(s.game).busState[bus];
        return produce(s, s => {
          getCurrentLevelData(s.game).busState[bus] = !oldBusState;
        });
      }
      else
        return s;
    }
    else {
      return produce(s, s => {
        if (p.x < editPage.length && p.x >= 0)
          s.iface.editTileIx = p.x;
      });
    }
  }
  else if (p.y == 1) {
    return produce(s, s => {
      if (p.x < tools.length && p.x >= 0)
        s.iface.toolState = initialToolState(tools[p.x]);
    });
  }
  else {
    return s;
  }
}

export function show_empty_tile_override(s: MainState): boolean {
  return !s.iface.keysDown['KeyN']; // XXX Debugging
}

/** The levels as they should be saved, with empty tiles removed. */
export function getAllLevels(levels: Record<string, LevelData>): Record<string, LevelData> {
  return mapValues(levels, ld => {
    const layer: DynamicLayer = { tiles: {} };
    for (const [k, v] of Object.entries(ld.initOverlay.tiles)) {
      if (!isEmptyTile(v))
        layer.tiles[k] = v;
    }
    return {
      initOverlay: layer,
      boundRect: ld.boundRect,
      busState: ld.busState,
      playerStart: ld.playerStart,
    };
  });
}
