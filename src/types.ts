import { MotiveMove } from './core/types';

/** A more general move than {@link MotiveMove} which includes
 * resetting the level or other UI actions. */
export type Move =
  | MotiveMove
  | 'reset'
  | 'recenter'
  ;

/** Level editor tool choice. */
export type Tool =
  | 'play_tool'
  | 'hand_tool'
  | 'pencil_tool'
  | 'modify_tool'
  | 'test_tool'
  | 'start_tool'
  ;

/** A state of a tool button in the editor UI. */
export type ToolTile =
  | `${Tool}_inactive`
  | `${Tool}_active`
  ;
