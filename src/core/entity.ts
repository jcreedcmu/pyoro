import { Point } from './lib/point';
import { DynamicTile, Tile } from './types';

export type EntityId =
  | { t: 'player' }
  | { t: 'mobileId', id: MobileId }
  ;

export type EntityInfo =
  | { t: 'player' }
  | { t: 'mobileId', id: MobileId, mtp: MobileType }
  ;

export type MobileId = string;

export type MobileType =
  | { t: 'wood_box' }
  | { t: 'metal_box' }
  ;

export type EntityState = {
  id: MobileId,
  etp: MobileType,
  pos: Point,
  impetus: Point,
  dead: boolean,
};

export function entityOfTile(tile: Tile): MobileType | undefined {
  switch (tile.t) {
    case 'wood_box': return { t: 'wood_box' };
    case 'metal_box': return { t: 'metal_box' };
    default: return undefined;
  }
}

export function entityOfDynamicTile(tile: DynamicTile): MobileType | undefined {
  switch (tile.t) {
    case 'static': return entityOfTile(tile.tile);
    default: return undefined;
  }
}

export function entityWeight(etp: MobileType): number {
  switch (etp.t) {
    case 'wood_box': return 1;
    case 'metal_box': return 2;
  }
}

export function eqEntityId(a: EntityId, b: EntityId): boolean {
  switch (a.t) {
    case 'player': return b.t == 'player';
    case 'mobileId': return b.t == 'mobileId' && a.id == b.id;
  }
}
