import { initBindings } from "./bindings";
import { centeredWorldFromView, defaultCameraZoom } from "./camera";
import { NUM_TILES } from "./constants";
import { mkLevel } from "./core/level";
import { allLevels } from "./level-data";
import { MainState, SettingsState, State } from "./state";
import { init_player } from "./core/game-state";
import { mapValues } from "./core/util";

export const initState: State = {
  t: 'title'
};

/** The world point the view is centered on when the game starts. */
const INITIAL_VIEW_CENTER = { x: -1, y: 0 };

export const initSettingsState: SettingsState = {
  musicVolume: 1,
  sfxVolume: 1,
  debugImpetus: false,
  controlPad: 'auto',
  bindings: initBindings,
  effects: [],
  keyModal: undefined,
};

export const initMainState: MainState = {
  modals: {},
  nonVisibleState: {
    mouseCache: undefined,
  },
  effects: [],
  settings: initSettingsState,
  levels: allLevels,
  currentLevel: 'start',
  levelCompleted: false,
  game: {
    player: { ...init_player, pos: allLevels.start.playerStart },
    level: mkLevel(allLevels.start),
    levelData: allLevels.start,
    inventory: {},
    lastSave: allLevels.start.playerStart,
    time: 0,
  },
  iface: {
    keysDown: {},
    // No canvas has been measured yet, so the field is taken to be its
     // nominal size; the clamp sorts it out on the first resize.
    world_from_view: centeredWorldFromView(
      INITIAL_VIEW_CENTER, defaultCameraZoom(), NUM_TILES),
    blackout: 0,
    editPageIx: 0,
    editTileIx: 0,
    toolState: { t: 'play_tool' },
    editTileRotation: 0,
    mouse: { t: 'up' },
    vd: null,
  },
  anim: null,
};
