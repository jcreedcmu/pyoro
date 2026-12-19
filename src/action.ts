import { Setter } from "./optic";
import { Point } from "./lib/point";
import { SE2 } from "./lib/se2";
import { PanelStateFieldTypes } from "./reduce";
import { ButtonedTileFields, DoorTileFields, MainState, TimedTileFields, ToolState } from "./state";
import * as testTools from './test-tools';
import { SettingsAction } from "./settings";
import { KeyBindableAction } from "./key-bindable";
import { ViewData } from "./view-data";

export type Dispatch = (a: Action) => void;

export type Action =
  | { t: 'keyUp', key: string, code: string, name: string }
  | { t: 'keyDown', key: string, code: string, name: string }
  | { t: 'setState', s: MainState }
  | { t: 'mouseWheel', delta: number }
  | { t: 'mouseDown', point: Point, buttons: number }
  | { t: 'mouseUp' }
  | { t: 'mouseMove', point: Point }
  | { t: 'resize', vd: ViewData }
  | { t: 'setCamera', world_from_view: SE2 }
  | { t: 'nextFrame' }
  | PanelStateFieldTypes[keyof TimedTileFields]
  | PanelStateFieldTypes[keyof ButtonedTileFields]
  | PanelStateFieldTypes[keyof DoorTileFields]
  | { t: 'saveModifyPanel' }
  | { t: 'setCurrentLevel', name: string }
  | { t: 'setField', setter: Setter<MainState> }
  | { t: 'testToolsAction', action: testTools.Action }
  | { t: 'cacheMouse', p: Point }
  | { t: 'openSettings' }
  | { t: 'settingsAction', action: SettingsAction }
  | { t: 'cancelModals' }
  | { t: 'openRenameLevel', src: string }
  | { t: 'doRename', src: string, dst: string }
  | { t: 'cropLevel' }
  | { t: 'startGame' }
  | KeyBindableAction
  ;
