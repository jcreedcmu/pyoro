import * as React from 'react';
import { Action } from './action';
import { doEffect } from './effect';
import { extractEffects, postExtractEffects } from './extract-effects';
import { initMainState, initState } from './init-state';
import { MainComp } from './main-comp';
import { reduceMain } from './reduce';
import { MainState, SettingsState, State } from './state';
import { TitleCard } from './title';
import { useEffectfulReducer } from './use-effectful-reducer';
import { reduceSettings, Settings } from './settings';
import { produce } from 'immer';
import { useLoadState } from './assets';
import { provideMusic } from './sound';
import { Effect } from './effect-types';
import { LevelSelect } from './components/level-select';
import { allLevelsOf, startLevel } from './levels';

/** The levels offered by the level select; names starting with `_` are test levels. */
function selectableLevels(main: MainState): string[] {
  return Object.keys(allLevelsOf(main)).filter(name => !name.startsWith('_')).sort();
}

function reduceWithEffects(state: State, action: Action): { state: State, effects: Effect[] | undefined } {
  switch (state.t) {
    case 'main': {
      if (action.t == 'openSettings') {
        return { state: { t: 'settings', prev: state.state, settingsState: state.state.settings }, effects: [] };
      }
      const { state: mstate, effects } = extractEffects<Action, Effect, MainState>(reduceMain)(state.state, action);
      if (mstate.levelCompleted) {
        const main = produce(mstate, s => { s.levelCompleted = false; });
        return { state: { t: 'levelSelect', main }, effects: [...(effects ?? []), { t: 'stopMusic' }] };
      }
      return { state: { t: 'main', state: mstate }, effects };
    }
    case 'levelSelect': {
      switch (action.t) {
        case 'selectLevel':
          return { state: { t: 'main', state: startLevel(state.main, action.name) }, effects: [] };
        default:
          return { state, effects: [] };
      }
    }
    case 'title': {
      switch (action.t) {
        case 'startGame':
          return { state: { t: 'levelSelect', main: initMainState }, effects: [] };
        default:
          return { state, effects: [] };
      }
    }
    case 'settings': {
      if (action.t == 'settingsAction') {
        const res = reduceSettings(state.settingsState, action.action);
        switch (res.t) {
          case 'settingsState': {
            const { state: settingsState, effects } = postExtractEffects<Effect, SettingsState>(res.state);
            return { state: { t: 'settings', prev: state.prev, settingsState }, effects };
          }
          case 'cancel': return {
            state: { t: 'main', state: state.prev },
            effects: [{ t: 'realizeSoundSettings', musicVolume: state.prev.settings.musicVolume, sfxVolume: state.prev.settings.sfxVolume }],
          };
          case 'ok': return {
            state: { t: 'main', state: produce(state.prev, s => { s.settings = res.state; }) },
            effects: [{ t: 'realizeSoundSettings', musicVolume: state.settingsState.musicVolume, sfxVolume: state.settingsState.sfxVolume }],
          };
        }
      }
      else {
        throw new Error('incompatible action');
      }
    }
  }
}

export function App(props: {}): JSX.Element {
  const [state, dispatch] = useEffectfulReducer(initState, reduceWithEffects, doEffect);
  const loadState = useLoadState();

  React.useEffect(() => {
    if (loadState.t == 'done') {
      provideMusic(loadState.assets.music);
    }
  }, [loadState.t]);

  switch (state.t) {
    case 'main':
      // The play button that leaves the title card only exists once
      // the assets are in hand, so this fallback shouldn't come up.
      if (loadState.t != 'done')
        return <TitleCard loadState={loadState} dispatch={dispatch} />;
      return <MainComp state={state.state} assets={loadState.assets} dispatch={dispatch} />;
    case 'title': return <TitleCard loadState={loadState} dispatch={dispatch} />;
    case 'levelSelect': return <LevelSelect levels={selectableLevels(state.main)} dispatch={dispatch} />;
    case 'settings': return <Settings state={state.settingsState} prev={state.prev} dispatch={action => dispatch({ t: 'settingsAction', action })} />;
  }
}
