import { produce } from 'immer';
import { Point } from './core/lib/point';
import { SE2 } from './lib/se2';
import { IfaceState, MainState } from './state';

export function isToolbarActive(state: MainState): boolean {
  return state.iface.toolState.t != 'play_tool';
}

export function getMouseCache(state: MainState): Point | undefined {
  return state.nonVisibleState.mouseCache;
}

export function setMouseCache(state: MainState, p: Point | undefined): void {
  state.nonVisibleState.mouseCache = p;
}

export function setWorldFromView(state: IfaceState, world_from_view: SE2): IfaceState {
  return produce(state, s => {
    s.world_from_view = world_from_view;
  });
}
