import { produce } from 'immer';
import { setWorldFromView } from './main-state-access';
import { cameraZoomOfWorldFromView, centeredWorldFromView, defaultCameraZoom } from './camera';
import { vscale } from './core/lib/point';
import { compose, translate } from './lib/se2';
import { IfaceState, MainState } from './state';
import { getFieldTiles, getWorldFromView, lerpSE2 } from './transforms';
import { Animation } from './animation-types';
import { CHANGE_ROOM_FADE_OUT, CHANGE_ROOM_FRAMES, CHANGE_ROOM_HOLD, DEATH_FADE_OUT, DEATH_FRAMES, DEATH_HOLD, duration } from './core/game-animation';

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
  }
}

/** Duration in frames of any animation the UI presents. */
export function uiDuration(a: Animation): number {
  switch (a.t) {
    case 'ViewPortAnimation': return 4;
    case 'RecenterAnimation': return 4;
    default: return duration(a);
  }
}
