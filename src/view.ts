import { produce } from 'immer';
import { COMBO_THRESHOLD } from './core/constants';
import { editTiles, guiData, NUM_INVENTORY_ITEMS, NUM_TILES, rotateTile, SCALE, TILE_SIZE, tools } from './constants';
import { isToolbarActive } from './main-state-access';
import { emptyTile, getItem, PointMap, putItem } from './core/layer';
import { fillRect, fillText, pathRect, strokeRect } from './lib/dutil';
import { int, Point, vdiag, vint, vm, vm2, vscale, vsub } from './core/lib/point';
import { apply, compose, inverse, mkSE2 } from './lib/se2';
import { apply_to_rect } from './lib/se2-extra';
import { Rect } from './core/lib/types';
import { DEBUG } from './debug';
import { renderIfaceAnims, show_empty_tile_override, tileOfState } from './model';
import { gameStateAtFrame } from './animation';
import { isGameAnimation } from './animation-types';
import { IfaceState, MainState } from './state';
import { Combo, GameState, getBoundRect, getCurrentLevel, getCurrentLevelData } from './core/game-state';
import { getTestState } from './test-state';
import { getCanvasFromWorld, getWorldFromCanvas, getWorldFromView } from './transforms';
import { Item, PlayerSprite, Tile } from './core/types';
import { ToolTile } from './types';
import * as u from './core/util';
import { rgba } from './core/util';
import { MobileType } from './core/entity';
import { WidgetPoint, ViewData } from './view-data';

// Functional View Data
export type FView = {
  d: CanvasRenderingContext2D;
  vd: ViewData;
  spriteImg: HTMLImageElement;
}

/** The play field's rect within the canvas, in canvas units. */
export function fieldRectInCanvas(vd: ViewData): Rect {
  return { p: vd.origin, sz: vm(vd.fsize, s => s * SCALE) };
}

/**
 * Returns combo data in human readable form
 */
export function stringOfCombo(c: Combo): string {
  if (c == undefined) return 'none';
  return `(${c.dir.x}, ${c.dir.y}) x ${c.rep}`;
}

function drawScaled(fv: FView, state: MainState): void {
  const { d, vd } = fv;
  const { origin, wsize } = vd;
  const field = fieldRectInCanvas(vd);

  // background
  d.fillStyle = guiData.stage_color;
  d.fillRect(0, 0, wsize.x, wsize.y);
  d.fillStyle = guiData.background_color;
  d.fillRect(field.p.x, field.p.y, field.sz.x, field.sz.y);

  // set up clip rect for main play field
  d.save();
  d.beginPath();
  d.rect(field.p.x, field.p.y, field.sz.x, field.sz.y);
  d.clip();

  drawField(fv, state);
  drawEntities(fv, state);

  const ts = state.iface.toolState;
  if (ts.t == 'modify_tool' && ts.modifyCell !== null) {
    drawWorldTileSelection(fv, state.iface, ts.modifyCell);
  }
  d.restore();

  if (isToolbarActive(state)) {
    drawEditorStuff(fv, state);
  }

  // Draw fade effect for death and restart
  if (state.iface.blackout) {
    const c = u.rgbOfColor(guiData.stage_color);
    d.fillStyle = rgba(c.r, c.g, c.b, state.iface.blackout);
    d.fillRect(field.p.x, field.p.y, field.sz.x, field.sz.y);
    return;
  }

  if (DEBUG.devicePixelRatio) {
    d.fillStyle = "black";
    d.fillRect(200, 100.25, 100, 0.5);
    d.fillRect(200, 110.5, 100, 0.5);
    d.fillRect(200, 120.75, 100, 0.5);
    d.fillRect(200, 131, 100, 0.5);
  }

  const debugLines: string[] = [];

  if (isToolbarActive(state)) {
    if (DEBUG.gameTime) {
      debugLines.push(`time: ${state.game.time}`);
    }
    if (DEBUG.impetus) {
      debugLines.push(`impetus: ${JSON.stringify(state.game.player.impetus)}`);
    }
    if (DEBUG.combo) {
      debugLines.push(`combo: ${stringOfCombo(state.game.player.combo)}`);
    }

    debugLines.forEach((line, i) => {
      d.fillStyle = 'white';
      d.font = '10px sans-serif';
      d.textBaseline = 'top';
      d.fillText(line, fv.vd.origin.x + 3, fv.vd.origin.y - (i + 1) * 15);
    });
  }
}

function spriteLocOfEntity(entity: MobileType, dead: boolean): Point {
  // This might need to change if we every break the injection from
  // entities into tiles, but this is good enough for now. The
  // typechecker will probably catch it.
  return spriteLocOfTile({ t: dead ? `${entity.t}_dead` : entity.t });
}

function spriteLocOfTile(tile: Tile): Point {
  switch (tile.t) {
    case 'box': return { x: 1, y: 4 };
    case 'box3': return { x: 3, y: 3 };
    case 'stone': return { x: 1, y: 7 };
    case 'fragile_box': return { x: 2, y: 6 };
    case 'empty': return { x: 0, y: 0 };
    case 'broken_box': return { x: 4, y: 3 };
    case 'up_box': return { x: 6, y: 6 };
    case 'spike': switch (tile.direction) {
      case 'up': return { x: 0, y: 3 };
      case 'right': return { x: 2, y: 3 };
      case 'left': return { x: 2, y: 4 };
      case 'down': return { x: 2, y: 5 };
    } break;
    case 'item': switch (tile.item) {
      case 'teal_fruit': return { x: 3, y: 5 };
      case 'coin': return { x: 3, y: 4 };
    } break;
    case 'save_point': return { x: 2, y: 2 };
    case 'grip_wall': return { x: 3, y: 0 };
    case 'coin_wall': return { x: 4, y: 5 };
    case 'button_on': return { x: 5, y: 5 };
    case 'button_off': return { x: 5, y: 6 };
    case 'timed_wall': return { x: 9, y: 2 };
    case 'buttoned_wall': return { x: 9, y: 3 };
    case 'bus_button': switch (tile.bus) {
      case 'red': return tile.on ? { x: 10, y: 6 } : { x: 10, y: 5 };
      case 'green': return tile.on ? { x: 11, y: 6 } : { x: 11, y: 5 };
      case 'blue': return tile.on ? { x: 12, y: 6 } : { x: 12, y: 5 };
    } break;
    case 'bus_block': switch (tile.bus) {
      case 'red': return tile.on ? { x: 10, y: 4 } : { x: 10, y: 3 };
      case 'green': return tile.on ? { x: 11, y: 4 } : { x: 11, y: 3 };
      case 'blue': return tile.on ? { x: 12, y: 4 } : { x: 12, y: 3 };
    } break;
    case 'motion_block': switch (tile.direction) {
      case 'up': return tile.on ? { x: 14, y: 4 } : { x: 14, y: 3 };
      case 'down': return tile.on ? { x: 13, y: 4 } : { x: 13, y: 3 };
      case 'left': return tile.on ? { x: 15, y: 4 } : { x: 15, y: 3 };
      case 'right': return tile.on ? { x: 16, y: 4 } : { x: 16, y: 3 };
    } break;
    case 'door': return { x: 8, y: 6 };
    case 'side_breakable': return { x: 7, y: 6 };
    case 'wood_box': return { x: 7, y: 7 };
    case 'metal_box': return { x: 8, y: 7 };
    case 'wood_box_dead': return { x: 9, y: 7 };
    case 'metal_box_dead': return { x: 8, y: 7 }; // XXX nothing can destroy metal boxes right now
    case 'ladder': return { x: 6, y: 7 };
    case 'water': return { x: 5, y: 7 };
  }
}

function spriteLocOfPlayer(s: PlayerSprite): Point {
  switch (s) {
    case 'player': return { x: 1, y: 2 };
    case 'player_dead': return { x: 2, y: 0 };
    case 'player_fall': return { x: 1, y: 0 };
    case 'player_rise': return { x: 1, y: 1 };
    case 'player_wall': return { x: 2, y: 1 };
    case 'player_crouch': return { x: 3, y: 6 };
    case 'player_run': return { x: 3, y: 2 };
  }
}

function spriteLocOfTool(s: ToolTile): Point {
  switch (s) {
    case 'hand_tool_inactive': return { x: 10, y: 0 };
    case 'hand_tool_active': return { x: 10, y: 1 };
    case 'pencil_tool_inactive': return { x: 11, y: 0 };
    case 'pencil_tool_active': return { x: 11, y: 1 };
    case 'modify_tool_inactive': return { x: 12, y: 0 };
    case 'modify_tool_active': return { x: 12, y: 1 };
    case 'play_tool_inactive': return { x: 13, y: 0 };
    case 'play_tool_active': return { x: 13, y: 1 };
    case 'test_tool_inactive': return { x: 14, y: 0 };
    case 'test_tool_active': return { x: 14, y: 1 };
    case 'start_tool_inactive': return { x: 15, y: 0 };
    case 'start_tool_active': return { x: 15, y: 1 };
  }
}

function cell_rect_in_world(p_in_world: Point): Rect {
  return { p: p_in_world, sz: { x: 1, y: 1 } };
}

/** Device pixels per canvas unit. */
function pixelsPerUnit(vd: ViewData): number {
  return devicePixelRatio * vd.zoom;
}

/**
 * Rounds a canvas-unit coordinate to the nearest device pixel
 * boundary. Cell rects are snapped edge by edge so that a cell's far
 * edge and its neighbor's near edge come out of the same expression
 * and meet exactly. Without this, a camera at fractional zoom rounds
 * adjacent cells apart and leaves hairline gaps between tiles.
 */
function snapToDevicePixel(vd: ViewData, v: number): number {
  const ppu = pixelsPerUnit(vd);
  return Math.round(v * ppu) / ppu;
}

function snapRectToDevicePixels(vd: ViewData, rect: Rect): Rect {
  const min = vm(rect.p, v => snapToDevicePixel(vd, v));
  const max = vm2(rect.p, rect.sz, (p, sz) => snapToDevicePixel(vd, p + sz));
  return { p: min, sz: vsub(max, min) };
}

function cell_rect_in_canvas(vd: ViewData, iface: IfaceState, p_in_world: Point): Rect {
  return snapRectToDevicePixels(vd,
    apply_to_rect(getCanvasFromWorld(vd, iface), cell_rect_in_world(p_in_world)));
}

const metrics: (keyof TextMetrics)[] = [
  'actualBoundingBoxAscent',
  'actualBoundingBoxDescent',
  'actualBoundingBoxLeft',
  'actualBoundingBoxRight',
  'alphabeticBaseline',
  'emHeightAscent',
  'emHeightDescent',
  'fontBoundingBoxAscent',
  'fontBoundingBoxDescent',
  'hangingBaseline',
  'ideographicBaseline',
  'width',
];



function drawDebugText(fv: FView, text: string, p_in_canvas: Point): void {
  const { d } = fv;
  d.textAlign = 'center';
  d.textBaseline = 'middle';
  const font = '12px sans-serif';
  d.font = font;
  const measure = d.measureText(text);
  const textRect = u.insetRect(u.rectOfBrect({
    min: { x: p_in_canvas.x - measure.actualBoundingBoxLeft, y: p_in_canvas.y - measure.actualBoundingBoxAscent },
    max: { x: p_in_canvas.x + measure.actualBoundingBoxRight, y: p_in_canvas.y + measure.actualBoundingBoxDescent }
  }), -3);

  fillRect(d, textRect, '#fff');
  strokeRect(d, textRect, '#000', 1);
  fillText(d, text, p_in_canvas, '#000', font);
}

function drawEntities(fv: FView, state: MainState): void {
  const level = getCurrentLevel(state.game);
  level.entities.forEach(ent => {
    const rect_in_canvas = cell_rect_in_canvas(fv.vd, state.iface, ent.pos);
    draw_sprite(fv, spriteLocOfEntity(ent.etp, ent.dead), rect_in_canvas);
    if (state.settings.debugImpetus) {
      drawDebugText(fv, `${ent.impetus.x},${ent.impetus.y}`, u.rectMidpoint(rect_in_canvas));
    }
  });
}

function drawField(fv: FView, state: MainState): void {
  const player = state.game.player;
  const { d } = fv;

  const world_from_view = getWorldFromView(state.iface);
  const levelBounds = getBoundRect(state.game);

  // emptyTileOverride "temporarily" displays things as empty, for
  // which we want to retain some kind of convenient way of reinstating
  // them. Therefore I am using this for savepoints (because I want old
  // savepoints to spring back into existence when I change lastSave)
  // but not any longer for other inventory stuff, which I just want to
  // statefully update in the actual overlay layer.
  const emptyTileOverride: PointMap<boolean> = { tiles: {} };
  putItem(emptyTileOverride, state.game.lastSave, true);

  const viewRect: Rect = { p: { x: 0, y: 0 }, sz: state.iface.vd?.fsize ?? fv.vd.fsize };
  const viewBrect_in_world = u.brectOfRect(apply_to_rect(world_from_view, viewRect));
  const fmin = vint(viewBrect_in_world.min);
  const fmax = vint(viewBrect_in_world.max);

  // draw the background
  for (let y = fmin.y; y <= fmax.y; y++) {
    for (let x = fmin.x; x <= fmax.x; x++) {
      const cell_in_world = { x, y };
      const viewIntent = state.iface.toolState.t != 'play_tool';
      let tile = tileOfState(state, cell_in_world, viewIntent);
      // For now, only do empty-tile overriding if the erstwhile tile is a save_point.
      if (getItem(emptyTileOverride, cell_in_world) && show_empty_tile_override(state) && tile.t == 'save_point')
        tile = emptyTile();

      const rect_in_canvas: Rect = cell_rect_in_canvas(fv.vd, state.iface, cell_in_world);

      if (u.pointInBrect(cell_in_world, levelBounds)) {
        draw_sprite(fv, spriteLocOfTile(tile), rect_in_canvas);
      }
      else {
        fillRect(d, rect_in_canvas, '#666');
      }
    }
  }

  const basePlayerSprite: PlayerSprite = player.dead ? 'player_dead' : player.animState;
  const playerSprite: PlayerSprite = (basePlayerSprite == 'player' &&
    player.combo != undefined && player.combo.dir.x != 0 && player.combo.rep >= COMBO_THRESHOLD) ? 'player_run' : basePlayerSprite;

  // In the editor, show where the player starts in this level.
  if (isToolbarActive(state)) {
    d.save();
    d.globalAlpha = 0.5;
    draw_sprite(fv, spriteLocOfPlayer('player'),
      cell_rect_in_canvas(fv.vd, state.iface, getCurrentLevelData(state.game).playerStart));
    d.restore();
  }

  // draw player
  const player_rect_in_canvas = cell_rect_in_canvas(fv.vd, state.iface, player.pos);
  draw_sprite(fv, spriteLocOfPlayer(playerSprite),
    player_rect_in_canvas,
    player.flipState == 'left');

  if (state.settings.debugImpetus) {
    drawDebugText(fv, `${player.impetus.x},${player.impetus.y}`, u.rectMidpoint(player_rect_in_canvas));
  }

}

function drawInventorySelection(d: CanvasRenderingContext2D, p: Point): void {
  d.fillStyle = rgba(0, 192, 192, 0.7);
  d.beginPath();
  d.rect(p.x * TILE_SIZE * SCALE, p.y * TILE_SIZE * SCALE, TILE_SIZE * SCALE, TILE_SIZE * SCALE);
  d.rect((p.x * TILE_SIZE + 1) * SCALE, (p.y * TILE_SIZE + 1) * SCALE, (TILE_SIZE - 2) * SCALE, (TILE_SIZE - 2) * SCALE);
  d.fill('evenodd');
}

function drawWorldTileSelection(fv: FView, iface: IfaceState, p_in_world: Point): void {
  const { d } = fv;
  d.fillStyle = rgba(0, 192, 192, 0.7);

  const world_from_view = getWorldFromView(iface);
  const canvas_from_view = mkSE2(vdiag(SCALE), fv.vd.origin);
  const canvas_from_world = compose(canvas_from_view, inverse(world_from_view));

  d.beginPath();
  const rect_in_canvas = apply_to_rect(canvas_from_world, cell_rect_in_world(p_in_world));
  pathRect(d, rect_in_canvas);
  pathRect(d, u.insetRect(rect_in_canvas, SCALE));
  d.fill('evenodd');
}

function drawEditorStuff(fv: FView, state: MainState): void {
  const { d, vd: { origin } } = fv;

  // toolbar
  tools.forEach((t, ix) => {
    raw_draw_sprite(fv.d, fv.spriteImg,
      spriteLocOfTool(t == state.iface.toolState.t ? `${t}_active` : `${t}_inactive`),
      { p: { x: ix * TILE_SIZE * SCALE, y: TILE_SIZE * SCALE }, sz: vdiag(TILE_SIZE * SCALE) });
  });

  const editPage = editTiles[state.iface.editPageIx];

  // background of tile list
  d.fillStyle = guiData.background_color;
  d.fillRect(0, 0, editPage.length * TILE_SIZE * SCALE, 1 * TILE_SIZE * SCALE);

  const levelInitBusState = getCurrentLevelData(state.game).busState;

  // tiles for pencil tool
  editPage.forEach((et, ix) => {
    let tile = rotateTile(et, state.iface.editTileRotation);
    if (tile.t == 'bus_block' || tile.t == 'bus_button') {
      const bus = tile.bus;
      tile = produce(tile, tl => { tl.on = levelInitBusState[bus] });
    }
    raw_draw_sprite(fv.d, fv.spriteImg, spriteLocOfTile(tile),
      { p: { x: ix * TILE_SIZE * SCALE, y: 0 }, sz: vdiag(TILE_SIZE * SCALE) });
  });

  // selected tile & selected tool
  drawInventorySelection(d, { x: state.iface.editTileIx, y: 0 });
}

/** The items the status bar has a slot for, in order. */
const STATUS_ITEMS: Item[] = ['teal_fruit', 'coin'];

/**
 * Draws the player's status onto its own canvas, which is its own band
 * of the window rather than a strip of the play field. `size` is that
 * band in css pixels; the backing store is expected to be `size` times
 * the device pixel ratio.
 *
 * Slots are as tall as the band, so the sprites are legible at whatever
 * height the band is given, independent of how far the field is zoomed.
 */
export function drawStatus(d: CanvasRenderingContext2D, spriteImg: HTMLImageElement,
  size: Point, game: GameState): void {
  const ratio = devicePixelRatio;
  d.save();
  d.scale(ratio, ratio);

  d.fillStyle = guiData.background_color;
  d.fillRect(0, 0, size.x, size.y);

  const slot = Math.min(size.y, size.x / NUM_INVENTORY_ITEMS);

  STATUS_ITEMS.forEach((item, ix) => {
    const count = game.inventory[item];
    if (count == undefined || count <= 0)
      return;
    const p = { x: ix * slot, y: (size.y - slot) / 2 };
    raw_draw_sprite(d, spriteImg, spriteLocOfTile({ t: 'item', item }),
      { p, sz: vdiag(slot) });

    // XXX temporary debugging count display, should do nice pixel font or something.
    if (count > 1) {
      const badge = slot * 7 / 16;
      const offset = slot - badge;
      d.fillStyle = 'white';
      d.fillRect(p.x + offset, p.y + offset, badge, badge);
      d.fillStyle = 'black';
      d.font = `${Math.round(badge * 0.9)}px sans-serif`;
      d.textBaseline = 'middle';
      d.textAlign = 'center';
      d.fillText(`${count}`, p.x + offset + badge / 2, p.y + offset + badge / 2);
    }
  });

  d.restore();
}

function raw_draw_sprite(d: CanvasRenderingContext2D, spriteImg: HTMLImageElement,
  sprite_loc: Point, rect_in_canvas: Rect, flip?: boolean): void {
  d.save();

  if (flip) {
    d.translate(rect_in_canvas.p.x + rect_in_canvas.sz.x / 2, 0);
    d.scale(-1, 1);
    d.translate(-rect_in_canvas.p.x - rect_in_canvas.sz.x / 2, 0);
    rect_in_canvas = {
      p: { x: rect_in_canvas.p.x, y: rect_in_canvas.p.y },
      sz: { x: rect_in_canvas.sz.x, y: rect_in_canvas.sz.y },
    };
  }
  d.imageSmoothingEnabled = false;
  d.drawImage(spriteImg,
    sprite_loc.x * TILE_SIZE, sprite_loc.y * TILE_SIZE,
    TILE_SIZE, TILE_SIZE,
    rect_in_canvas.p.x, rect_in_canvas.p.y,
    rect_in_canvas.sz.x, rect_in_canvas.sz.y);
  d.restore();
}

function draw_sprite_in_world(fv: FView, iface: IfaceState, sprite_loc: Point, p_in_world: Point): void {
  raw_draw_sprite(fv.d, fv.spriteImg, sprite_loc, cell_rect_in_canvas(fv.vd, iface, p_in_world));
}

// sprite_loc: position in sprite sheet, in tiles.
function draw_sprite(fv: FView, sprite_loc: Point, rect_in_canvas: Rect, flip?: boolean): void {
  // XXX check if totally out of bounds?
  raw_draw_sprite(fv.d, fv.spriteImg, sprite_loc, rect_in_canvas, flip);
}


export function drawView(fv: FView, state: MainState): void {
  const { d, vd } = fv;
  const ppu = pixelsPerUnit(vd);
  d.save();
  d.scale(ppu, ppu);

  let effectiveState = state;

  if (state.iface.toolState.t == 'test_tool') {
    const gameState = getTestState(state.iface.toolState.testToolState);
    effectiveState = {
      settings: state.settings,
      nonVisibleState: state.nonVisibleState,
      anim: state.anim,
      effects: state.effects,
      game: gameState,
      levels: state.levels,
      currentLevel: state.currentLevel,
      levelCompleted: state.levelCompleted,
      iface: state.iface,
      modals: {},
    }
  }
  else {
    // Here's where we let animators actually act
    const ams = state.anim;
    if (ams !== null) {
      effectiveState = {
        settings: state.settings,
        nonVisibleState: state.nonVisibleState,
        iface: renderIfaceAnims(ams.animator.anims, ams.frame, state),
        game: gameStateAtFrame(state.game, ams.animator.anims.filter(isGameAnimation), ams.frame),
        levels: state.levels,
        currentLevel: state.currentLevel,
        levelCompleted: state.levelCompleted,
        anim: state.anim, // Hmm, it's not 100% clear to me why I need this to be non-null
        effects: [],
        modals: {},
      };
    }
  }

  drawScaled(fv, effectiveState);
  d.restore();
}

/**
 * Number of css pixels per canvas unit, chosen so that the play field
 * exactly fits within `availSize` css pixels. Capped at 1 so that
 * screens with room to spare draw the field at exactly `SCALE`, and
 * floored at one device pixel per game pixel so that a window narrower
 * than the field overflows it rather than shrinking it away.
 */
function zoomOfAvailSize(availSize: Point, ratio: number): number {
  const gameSize = vm(NUM_TILES, NT => NT * TILE_SIZE);
  const fit = Math.min(
    availSize.x * ratio / gameSize.x,
    availSize.y * ratio / gameSize.y,
  );
  const devicePixelsPerGamePixel = Math.max(1, Math.min(fit, SCALE * ratio));
  return devicePixelsPerGamePixel / (SCALE * ratio);
}

/** The play field's rect in css pixels, relative to the canvas. */
export function fieldRectInCss(vd: ViewData): Rect {
  return {
    p: vscale(vd.origin, vd.zoom),
    sz: vm(vd.fsize, s => s * SCALE * vd.zoom),
  };
}

/**
 * Sizes the canvas to `rect`, the box it occupies in the window, and
 * computes view data with the play field centered in it. The canvas is
 * the whole of the area the field has to work with, so there is no
 * second rect to reconcile it against.
 */
export function resizeView(c: HTMLCanvasElement, rect: Rect, fill: boolean): ViewData {
  const ratio = devicePixelRatio;
  const { p: clientOrigin, sz } = rect;

  c.width = sz.x * ratio;
  c.height = sz.y * ratio;

  c.style.width = sz.x + 'px';
  c.style.height = sz.y + 'px';

  if (fill) {
    // The field covers the whole canvas. Its width stays `NUM_TILES.x`
    // tiles across, so the same amount of level is visible whatever the
    // screen's width, and its height is however many tiles the canvas
    // has room for at that scale.
    const zoom = sz.x / (NUM_TILES.x * TILE_SIZE * SCALE);
    // Taken straight off the canvas rather than by way of a rounded
    // `wsize`, so that the field covers it to the pixel and leaves no
    // sliver of stage color along an edge.
    const fsize = vm(sz, s => s / (SCALE * zoom));
    return {
      origin: { x: 0, y: 0 },
      wsize: vm(fsize, f => f * SCALE),
      fsize,
      zoom,
      clientOrigin,
    };
  }

  const zoom = zoomOfAvailSize(sz, ratio);
  const wsize = vm(sz, s => int(s / zoom));
  const fsize = vm(NUM_TILES, NT => NT * TILE_SIZE);
  const origin = vm2(wsize, fsize, (w, f) => int((w - f * SCALE) / 2));

  return { origin, wsize, fsize, zoom, clientOrigin };
}

/** Converts a point in browser client coordinates to canvas units. */
export function canvasPointOfClientPoint(vd: ViewData, p: Point): Point {
  return vscale(vsub(p, vd.clientOrigin), 1 / vd.zoom);
}

export function wpoint_of_vd(vd: ViewData, p_in_canvas: Point, s: MainState): WidgetPoint {
  const { origin } = vd;

  const world_size = vm(vd.fsize, s => s * SCALE);
  if (u.inrect(p_in_canvas, { p: origin, sz: world_size }))
    return {
      t: 'World',
      p_in_world: vint(apply(getWorldFromCanvas(vd, s.iface), p_in_canvas)),
    };
  else if (isToolbarActive(s)) {
    const rv: WidgetPoint = {
      t: 'Toolbar',
      tilePoint: vm(p_in_canvas, p => int(p / (SCALE * TILE_SIZE))),
    }
    return rv;
  }
  else {
    return {
      t: 'None',
      p_in_canvas,
    }
  }
}
