export type Effect =
  | { t: 'scheduleFrame' }
  | { t: 'saveOverlay' }
  | { t: 'stopMusic' }
  | { t: 'realizeSoundSettings', musicVolume: number, sfxVolume: number }
  | { t: 'soundEffect', sound: SoundEffect };
;

export type SoundEffect =
  | { t: 'click' }
  | { t: 'beep' }
  | { t: 'setGain', gain: number }
  ;
