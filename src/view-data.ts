import { Point } from './core/lib/point';

export type WidgetPoint =
  | { t: 'Toolbar', tilePoint: Point }
  | { t: 'World', p_in_world: Point }
  | { t: 'None', p_in_canvas: Point }
  ;

/**
 * Geometry of the drawing surface. `wsize` and `origin` are measured in
 * *canvas units*, which are css pixels divided by `zoom`, and all
 * drawing happens in canvas units. `fsize` is in view pixels, which are
 * canvas units divided by `SCALE`.
 */
export type ViewData = {
  wsize: Point, // the canvas's size
  origin: Point, // the origin of the play area, as an offset within the canvas
  fsize: Point, // the play area's size, in view pixels
  zoom: number, // css pixels per canvas unit
  clientOrigin: Point, // where the canvas sits in the window, in css pixels
};
