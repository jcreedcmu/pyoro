import { Dispatch } from './action';
import { FRAME_DURATION_MS } from './constants';
import { LevelData } from './core/level';
import { logger } from './debug';
import { getAllLevels } from './model';
import { allLevelsOf } from './levels';
import { getSoundService, setMusicVolume, setSfxVolume, stopMusic } from './sound';
import { MainState, State } from './state';
import { Effect, SoundEffect } from './effect-types';

export function doEffect(state: State, dispatch: Dispatch, effect: Effect) {
  switch (state.t) {
    case 'main':
      const mstate = state.state;
      switch (effect.t) {
        case 'scheduleFrame':
          setTimeout(() => { dispatch({ t: 'nextFrame' }); }, FRAME_DURATION_MS);
          break;
        case 'saveOverlay':
          const levels: Record<string, LevelData> = getAllLevels(allLevelsOf(mstate));
          const req = new Request('/save', {
            method: 'POST',
            body: JSON.stringify(levels),
            headers: {
              'Content-Type': 'application/json',
            }
          });
          fetch(req).then(r => r.json())
            .then(x => logger('networkRequest', x))
            .catch(console.error);
          break;
        case 'soundEffect': doSoundEffect(effect.sound); return;
        case 'stopMusic': stopMusic(); return;
        case 'realizeSoundSettings': {
          setSfxVolume(effect.sfxVolume);
          setMusicVolume(effect.musicVolume);
        } return;
      }
      return;
    case 'levelSelect': {
      switch (effect.t) {
        case 'soundEffect': doSoundEffect(effect.sound); return;
        case 'stopMusic': stopMusic(); return;
      }
      return;
    }
    case 'settings': {
      switch (effect.t) {
        case 'realizeSoundSettings': {
          setSfxVolume(effect.sfxVolume);
          setMusicVolume(effect.musicVolume);
        } return;
      }
    }
  }
}

export function doSoundEffect(se: SoundEffect): void {
  switch (se.t) {
    case 'click': getSoundService().click(); return;
    case 'beep': getSoundService().beep(); return;
    case 'setGain': getSoundService().setGain(se.gain); return;
  }
}
