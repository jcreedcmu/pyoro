import { produce } from 'immer';
import { setWorldFromView } from './main-state-access';
import { cameraZoomOfWorldFromView, centeredWorldFromView, defaultCameraZoom } from './camera';
import { vlerp, vscale } from './core/lib/point';
import { compose, translate } from './lib/se2';
import { IfaceState, MainState } from './state';
import { getFieldTiles, getWorldFromView, lerpSE2 } from './transforms';
import { Animation, isGameAnimation } from './animation-types';
import { GameAnimation } from './core/animation-types';
import { applyGameAnimation } from './core/game-animation';
import { enterLevel, setMobileById } from './core/game-state-access';
import { levelDataOf } from './levels';
import { GameState, getMobileById, getOverlay } from './core/game-state';
import { putTileInDynamicLayer } from './core/layer';

const MOVE_FRAMES = 4;

const DEATH_FADE_OUT = 2;
const DEATH_HOLD = 0;
const DEATH_FADE_IN = 2;
const DEATH_FRAMES = DEATH_FADE_OUT + DEATH_HOLD + DEATH_FADE_IN;

const CHANGE_ROOM_FADE_OUT = 2;
const CHANGE_ROOM_HOLD = 0;
const CHANGE_ROOM_FADE_IN = 2;
const CHANGE_ROOM_FRAMES = CHANGE_ROOM_FADE_OUT + CHANGE_ROOM_HOLD + CHANGE_ROOM_FADE_IN;

/** A convenience type for two perspectives on time during an animation. */
export type Time = {
  /** The fraction of the animation's duration that has been completed, in [0,1] */
  t: number,
  /** The number of frames since the animation has started. */
  fr: number,
};

export function applyIfaceAnimation(a: Animation, state: MainState, frc: number | 'complete'): IfaceState {
  const dur = uiDuration(a);
  const fr = frc == 'complete' ? dur : frc;
  const t = fr / dur;

  const { game, iface } = state;
  // Animations that reframe the view keep whatever zoom the player is at.
  const zoom = cameraZoomOfWorldFromView(getWorldFromView(iface));
  const fieldTiles = getFieldTiles(iface.vd);

  switch (a.t) {
    case 'PlayerAnimation': return iface;
    case 'ViewPortAnimation': {
      const world_from_view = getWorldFromView(iface);
      return setWorldFromView(iface, compose(translate(vscale(a.dpos_in_world, t)), world_from_view));
    }
    case 'MeltAnimation': return iface;
    case 'ResetAnimation': {
      let blackout = produce(iface, s => {
        if (fr <= DEATH_FADE_OUT) {
          s.blackout = fr / DEATH_FADE_OUT;
        }
        else if (fr <= DEATH_FADE_OUT + DEATH_HOLD) {
          s.blackout = 1;
        }
        else {
          s.blackout = (DEATH_FRAMES - fr) / DEATH_FADE_OUT;
        }
      });
      if (fr >= DEATH_FADE_OUT) {
        blackout = setWorldFromView(blackout,
          centeredWorldFromView(game.lastSave, zoom, fieldTiles));
      }
      return blackout;
    }
    case 'SavePointChangeAnimation': return iface;
    case 'RecenterAnimation': {
      // Recentering is also the way back out of a zoom the player
      // pinched to, so it restores the default rather than keeping it.
      const target = centeredWorldFromView(
        game.player.pos, defaultCameraZoom(), fieldTiles);
      return setWorldFromView(iface, lerpSE2(getWorldFromView(iface), target, t));
    }
    case 'ItemGetAnimation': return iface;
    case 'SpendCoinAnimation': return iface;
    case 'ButtonToggleAnimation': return iface;
    case 'BusButtonToggleAnimation': return iface;
    case 'ChangeLevelAnimation': {
      let blackout = produce(iface, s => {
        if (fr <= CHANGE_ROOM_FADE_OUT) {
          s.blackout = fr / CHANGE_ROOM_FADE_OUT;
        }
        else if (fr <= CHANGE_ROOM_FADE_OUT + CHANGE_ROOM_HOLD) {
          s.blackout = 1;
        }
        else {
          s.blackout = (CHANGE_ROOM_FRAMES - fr) / CHANGE_ROOM_FADE_OUT;
        }
      });
      if (fr >= CHANGE_ROOM_FADE_OUT)
        blackout = setWorldFromView(blackout,
          centeredWorldFromView(a.newPosition, zoom, fieldTiles));
      return blackout;
    }
    case 'EntityAnimation': {
      return iface;
    }
    case 'EntityDeathAnimation': {
      return iface;
    }
    case 'EarlyGenericMoveAnimation': {
      return iface;
    }
    case 'LateGenericMoveAnimation': {
      return iface;
    }
    case 'ExitLevelAnimation': {
      return iface;
    }
  }
}

/** Duration in frames of any animation the UI presents. */
export function uiDuration(a: Animation): number {
  switch (a.t) {
    case 'ViewPortAnimation': return MOVE_FRAMES;
    case 'RecenterAnimation': return MOVE_FRAMES;
    case 'PlayerAnimation': return MOVE_FRAMES;
    case 'MeltAnimation': return 2;
    case 'ResetAnimation': return DEATH_FRAMES;
    case 'SavePointChangeAnimation': return 2;
    case 'ItemGetAnimation': return 2;
    case 'SpendCoinAnimation': return 1;
    case 'ButtonToggleAnimation': return 1;
    case 'BusButtonToggleAnimation': return 1;
    case 'ChangeLevelAnimation': return CHANGE_ROOM_FRAMES;
    case 'ExitLevelAnimation': return 1;
    case 'EntityAnimation': return MOVE_FRAMES;
    case 'EntityDeathAnimation': return MOVE_FRAMES;
    case 'EarlyGenericMoveAnimation': return 1;
    case 'LateGenericMoveAnimation': return 1;
  }
}

/**
 * The frame from which an animation's effect on the game state is
 * drawn. Before it, {@link showInProgress} decides what is drawn.
 *
 * Where an animation reads game state that an earlier animation in
 * the list writes, its switch frame must not be earlier than that
 * animation's. `LateGenericMoveAnimation` reads the player's new
 * position, so it switches with `PlayerAnimation`.
 */
function switchFrame(a: GameAnimation): number {
  switch (a.t) {
    case 'PlayerAnimation': return MOVE_FRAMES;
    case 'MeltAnimation': return uiDuration(a);
    case 'ResetAnimation': return DEATH_FADE_OUT;
    case 'SavePointChangeAnimation': return uiDuration(a);
    case 'ItemGetAnimation': return 0;
    case 'SpendCoinAnimation': return 0;
    case 'ButtonToggleAnimation': return 0;
    case 'BusButtonToggleAnimation': return 0;
    case 'ExitLevelAnimation': return 0;
    case 'EntityAnimation': return MOVE_FRAMES;
    case 'EntityDeathAnimation': return 0.75 * MOVE_FRAMES;
    case 'EarlyGenericMoveAnimation': return 0;
    case 'LateGenericMoveAnimation': return MOVE_FRAMES;
  }
}

/**
 * What to draw for an animation before its switch frame.
 * @param a The animation
 * @param state The game state drawn so far for this frame
 * @param prev The game state before the move
 * @param t The fraction of the animation's duration that has elapsed
 */
function showInProgress(a: GameAnimation, state: GameState, prev: GameState, t: number): GameState {
  switch (a.t) {
    case 'PlayerAnimation':
      return produce(state, s => {
        s.player.pos = vlerp(state.player.pos, a.pos, t);
        s.player.animState = a.animState;
        s.player.flipState = a.flipState;
        s.player.impetus = a.impetus;
        s.player.dead = state.player.dead || (a.dead && t >= 0.75);
      });
    case 'MeltAnimation':
      return produce(state, s => {
        putTileInDynamicLayer(getOverlay(s), a.pos, { t: 'broken_box' });
      });
    case 'EntityAnimation': {
      const old = getMobileById(prev, a.id);
      if (old == undefined)
        return state;
      return setMobileById(state, a.id, produce(old, e => {
        e.pos = vlerp(old.pos, a.newEntity.pos, t);
        if (t >= 0.75)
          e.impetus = a.newEntity.impetus;
      }));
    }
    case 'EntityDeathAnimation': {
      const old = getMobileById(prev, a.id);
      if (old == undefined)
        return state;
      return setMobileById(state, a.id, produce(old, e => {
        e.dead = true;
      }));
    }
    default:
      return state;
  }
}

/**
 * The game state to draw at a frame of a move's animations. Positions
 * in it may be fractional.
 * @param prev The game state before the move
 * @param anims The move's game animations
 * @param frame The number of frames since the animations started
 */
export function gameStateAtFrame(prev: GameState, anims: GameAnimation[], frame: number): GameState {
  let s = prev;
  for (const a of anims) {
    s = frame >= switchFrame(a)
      ? applyGameAnimation(a, s)
      : showInProgress(a, s, prev, frame / uiDuration(a));
  }
  return s;
}

/**
 * The game state to draw at a frame of a move's animations, including
 * any change of level.
 * @param s The state before the move
 * @param anims The move's animations
 * @param frame The number of frames since the animations started
 */
export function drawnGameState(s: MainState, anims: Animation[], frame: number): GameState {
  let game = gameStateAtFrame(s.game, anims.filter(isGameAnimation), frame);
  for (const a of anims) {
    if (a.t == 'ChangeLevelAnimation' && frame >= CHANGE_ROOM_FADE_OUT)
      game = enterLevel(game, levelDataOf(s, a.newLevel), a.newPosition);
  }
  return game;
}
