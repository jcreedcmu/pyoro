import { Move } from './core/types';

export type Command =
  | 'prevEditTile'
  | 'nextEditTile'
  | 'saveOverlay'
  | 'rotateEditTile'
  | 'debug'
  | 'edit'
  | 'eyedropper'
  ;

export type KeyBindableTool =
  | 'play_tool'
  | 'hand_tool'
  | 'pencil_tool'
  ;

// These are amenable to keybindings because they have no arguments
export type KeyBindableToolState =
  | { t: KeyBindableTool }
  ;

// These are amenable to keybindings because they have no arguments
// (well, none beyond the one argument of the wrapper)
export type KeyBindableAction =
  | { t: 'doCommand', command: Command }
  | { t: 'doMove', move: Move }
  | { t: 'setCurrentToolState', toolState: KeyBindableToolState }
  ;

// This refines `string`.
export type ExternalKeyBind =
  | Command
  | Move
  | KeyBindableTool
  ;
