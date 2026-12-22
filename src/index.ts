import * as dat from 'dat.gui';
import { guiData } from './core/constants';
import { DEBUG } from './debug';
import { initView } from './init-view';
import { loadAssets } from './assets';

window.addEventListener('load', onload);

/**
 * Main initialization function
 */
export async function onload() {
  loadAssets();
  await run();

  if (DEBUG.datgui) {
    const gui = new dat.GUI();
    const colorCtr = gui.addColor(guiData, 'background_color');
    const stageCtr = gui.addColor(guiData, 'stage_color');
    colorCtr.onChange((value: string) => {
      guiData.background_color = value;
      //      app.redraw(); // XXX doesn't work now
    });
    stageCtr.onChange((value: string) => {
      guiData.stage_color = value;
      //    app.redraw(); // XXX doesn't work now
    });
  }
}

/**
 * Run the application
 */
async function run(): Promise<void> {
  initView();
}
