import { Player } from "./core/game-state";

export function getVerticalImpetus(player: Player): number {
  return player.impetus.y;
}
