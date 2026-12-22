import { Setter } from "./optic";
import { Point } from "./core/lib/point";
import { SE2 } from "./core/lib/se2";
import { ButtonedTileFields, DoorTileFields, MainState, TimedTileFields, ToolState, PanelStateFieldTypes, SettingsAction } from "./core/state";
import * as testTools from './test-tools';
import { KeyBindableAction } from "./core/key-bindable";
import { ViewData } from "./core/view-data";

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
