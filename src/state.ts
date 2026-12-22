import { RenameLevelData } from './rename-level';
import { GameState } from './core/game-state';
import { LevelData } from './core/level';
import { Point } from './core/lib/point';
import { SE2 } from './lib/se2';
import { Dict } from './core/lib/types';
import { DynamicTile } from './core/types';
import { Move } from './types';
import { KeyBindableAction, ExternalKeyBind, KeyBindableToolState } from './key-bindable';
import { Animator } from './animation-types';
import { Effect } from './effect-types';
import { ViewData } from './view-data';

export type AnimState = {
  animator: Animator,
  frame: number,
}

export type MouseState =
  | { t: 'up' }
  | { t: 'tileDrag', tile: DynamicTile }
  | { t: 'panDrag', init: Point, initWorldFromView: SE2 }

export type IfaceState = {
  keysDown: Record<string, boolean>,
  editPageIx: number,
  editTileIx: number,
  toolState: ToolState,
  editTileRotation: number,

  /**
   * The world coordinates of the top-left displayed tile. As a
   * transform, this would be the translation component of
   * world_from_view_tile.
   */
  world_from_view: SE2,

  blackout: number,
  mouse: MouseState,
  vd: ViewData | null,
};

/**
 * This is state which we don't expect to do rerenders based on it
 */
export type NonVisibleState = {
  mouseCache: Point | undefined,
};

export type ModalDialogs = {
  renameLevel?: RenameLevelData,
}

/**
 * All the state we need when we're in the middle of playing the game
 */
export type MainState = {
  settings: SettingsState,
  game: GameState,
  /**
   * All levels by name. The entry for the level being played may be
   * stale; `game.levelData` holds its up-to-date data.
   */
  levels: Record<string, LevelData>,
  /** The name of the level being played. */
  currentLevel: string,
  iface: IfaceState,
  anim: AnimState | null,
  effects: Effect[],
  nonVisibleState: NonVisibleState,
  modals: ModalDialogs,
};

/** Whether to show the on-screen control pad. 'auto' means to show it
 * when the browser reports a coarse primary pointer. */
export type ControlPadSetting =
  | 'auto'
  | 'on'
  | 'off'
  ;

export type SettingsState = {
  musicVolume: number,
  sfxVolume: number,
  debugImpetus: boolean,
  controlPad: ControlPadSetting,
  effects: Effect[],
  bindings: Dict<KeyBindableAction>,
  keyModal: ExternalKeyBind | undefined,
};

export type SettingsAction =
  | { t: 'cancel' }
  | { t: 'ok' }
  | { t: 'reset' }
  | { t: 'setMusicVolume', val: number }
  | { t: 'setSfxVolume', val: number }
  | { t: 'setDebugImpetus', val: boolean }
  | { t: 'setControlPad', val: ControlPadSetting }
  | { t: 'removeKeyBind', keysym: string }
  | { t: 'openChooseKey', ekb: ExternalKeyBind }
  | { t: 'addKeyBind', keysym: string, ekb: ExternalKeyBind }
  ;

export type State =
  | { t: 'main', state: MainState }
  | { t: 'settings', prev: MainState, settingsState: SettingsState }
  | { t: 'title' }
  ;


// In the interface, not in the model
export type TimedTileFields = { phase: string, on_for: string, off_for: string };
export type ButtonedTileFields = { x: string, y: string };
export type DoorTileFields = { destinationLevel: string };

/**
 * The type of fields in panel state
 */
export type PanelStateFieldTypes =
  { [P in keyof TimedTileFields]: { t: 'setPanelStateField', key: P, value: TimedTileFields[P] } }
  & { [P in keyof ButtonedTileFields]: { t: 'setPanelStateField', key: P, value: ButtonedTileFields[P] } }
  & { [P in keyof DoorTileFields]: { t: 'setPanelStateField', key: P, value: DoorTileFields[P] } }
  ;

export type ModifyPanelState =
  | { t: 'none' }
  | { t: 'timed' } & TimedTileFields
  | { t: 'buttoned' } & ButtonedTileFields
  | { t: 'door' } & DoorTileFields
  ;

export type TestToolState = {
  testIx: number,
  testTime: number
};

export type ToolState =
  | KeyBindableToolState
  | { t: 'modify_tool', modifyCell: Point | null, panelState: ModifyPanelState }
  | { t: 'test_tool', testToolState: TestToolState }
  | { t: 'start_tool' }
  ;
