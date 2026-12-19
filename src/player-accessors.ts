import { Player } from "./game-state";

export function getVerticalImpetus(player: Player): number {
  return player.impetus.y;
}
