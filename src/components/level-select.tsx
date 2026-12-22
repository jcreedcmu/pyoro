import * as React from 'react';
import { Dispatch } from '../action';
import { startMusic } from '../sound';

export type LevelSelectProps = {
  levels: string[],
  dispatch: Dispatch,
};

/** A screen listing the levels; choosing one starts it. */
export function LevelSelect(props: LevelSelectProps): JSX.Element {
  const { dispatch } = props;
  const buttons = props.levels.map(name =>
    <button key={name} className="title-button level-select-button"
      onClick={() => {
        // Before dispatching, so that this still counts as happening
        // inside the gesture handler.
        startMusic();
        dispatch({ t: 'selectLevel', name });
      }}>{name}</button>
  );
  return <div className="title-card level-select">
    <div className="level-select-heading">Choose a level</div>
    <div className="level-select-list">{buttons}</div>
  </div>;
}
