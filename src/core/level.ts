import { produce } from "immer";
import { entityOfDynamicTile, EntityState, MobileId } from "./entity";
import { DynamicLayer, emptyTile, getEmptyOverlay, getItem, putItem } from "./layer";
import { Point, vdiag } from "./lib/point";
import { Brect } from "./lib/types";
import { Bus } from "./types";
import { thickRectOfBrect } from "./util";

/**
 * The type of level data "at rest", as returned by {@link getAllLevels}.
 */
export type LevelData = {
  initOverlay: DynamicLayer,
  boundRect: Brect,
  busState: Record<Bus, boolean>,
  /** Where the player starts when entering the level. */
  playerStart: Point,
}

/**
 * The type of level data "in flight", as we're playing the game.
 */
export type Level = {
  overlay: DynamicLayer,
  entityCounter: number,
  busState: Record<Bus, boolean>,
  entities: EntityState[],
}

export function getMobileId(level: Level): [Level, MobileId] {
  const ec = level.entityCounter;
  return [
    produce(level, l => {
      l.entityCounter = ec + 1;
    }),
    `mobile${ec}`
  ];
}

/**
 * @returns An empty level.
 */
export function emptyLevel(): Level {
  return mkLevel(emptyLevelData());
}

/**
 * @returns An empty level data.
 */
export function emptyLevelData(): LevelData {
  return {
    initOverlay: getEmptyOverlay(),
    boundRect: { min: { x: 0, y: 0 }, max: { x: 0, y: 0 } },
    busState: { red: false, green: false, blue: false },
    playerStart: { x: 0, y: 0 },
  };
}

/**
 * Given a level "at rest", create the data structure that represents
 * level state during play.
 */
export function mkLevel(ld: LevelData): Level {
  let level: Level = {
    entityCounter: 0,
    overlay: getEmptyOverlay(),
    busState: ld.busState,
    entities: [],
  };

  const entityReplacements: { ent: EntityState, p: Point }[] = [];
  const rect = thickRectOfBrect(ld.boundRect);
  for (let y = ld.boundRect.min.y; y < ld.boundRect.max.y; y++) {
    for (let x = ld.boundRect.min.x; x < ld.boundRect.max.x; x++) {
      const tile = getItem(ld.initOverlay, { x, y })
      if (tile == undefined) continue;
      const etp = entityOfDynamicTile(tile);
      if (etp == undefined) continue;
      let id;
      [level, id] = getMobileId(level);
      entityReplacements.push({
        p: { x, y },
        ent: {
          dead: false,
          id,
          etp,
          impetus: vdiag(0),
          pos: { x, y },
        }
      });
    }
  }

  return produce(level, l => {
    entityReplacements.forEach(({ p, ent }) => {
      l.entities.push(ent);
      putItem(l.overlay, p, { t: 'static', tile: emptyTile() });
    });
  });
}
