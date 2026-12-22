import { produce } from 'immer';
import { COMBO_THRESHOLD, PLAYER_WEIGHT } from './constants';
import { pointMapEntries, tileEq } from './layer';
import { Point, vadd, vplus } from './lib/point';
import { entityAtPoint, ForcedBlock, ForceType, getItem, isDeadly, isSupportedInStateExcluding } from './model-utils';
import { entityTick, fblock, SupportData } from './physics';
import { GameState, Player, getCurrentLevel } from "./game-state";
import { Facing, MotiveMove, Move, PlayerSprite, Tile } from './types';
import { clamp } from './util';
import { EntityId, entityWeight, eqEntityId } from './entity';
import { tileOfGameState } from './board';
import { Animation } from './animation-types';

function motiveOfMove(move: MotiveMove): Point {
  switch (move) {
    case 'up': return { x: 0, y: -1 };
    case 'down': return { x: 0, y: 1 };
    case 'left': return { x: -1, y: 0 };
    case 'right': return { x: 1, y: 0 };
    case 'up-left': return { x: -1, y: -1 };
    case 'up-right': return { x: 1, y: -1 };
  }
}

// null means "don't change the flip state"
function get_flip_state(move: MotiveMove): Facing | null {
  switch (move) {
    case 'left':
    case 'up-left':
      return 'left';
    case 'right':
    case 'up-right':
      return 'right';
    case 'up':
    case 'down':
      return null;
  }
}

function forceBlock(s: GameState, pos: Point, tile: Tile): Animation[] {
  switch (tile.t) {
    case 'fragile_box':
      return [{ t: 'MeltAnimation', pos }];
    case 'side_breakable':
      return [{ t: 'MeltAnimation', pos }];
    case 'coin_wall':
      if ((s.inventory.coin ?? 0) >= 1) {
        return [{ t: 'SpendCoinAnimation', pos }];
      }
      else {
        return [];
      }
    case 'bus_button':
      return [{ t: 'BusButtonToggleAnimation', bus: tile.bus }];
    case 'button_on': // fallthrough intentional
    case 'button_off':
      return [{ t: 'ButtonToggleAnimation', pos }];
    default: return [];
  }
}

function getDoorPassAnim(s: GameState, move: Move): Animation[] | undefined {
  const tileAt = tileOfGameState(s, s.player.pos);
  if (move == 'down' && tileAt.t == 'door') {
    const newLevel = tileAt.destinationLevel;
    const oldLevel = s.currentLevel;
    const destTiles = pointMapEntries(s.levels[newLevel].initOverlay);
    const reciprocalDoor = destTiles.find(({ loc, value }) => value.t == 'door' && value.destinationLevel == oldLevel);
    let newPosition;
    if (reciprocalDoor == undefined) {
      console.error(`couldn't find reciprocal door`);
      newPosition = { x: 0, y: 0 };
    }
    else {
      newPosition = reciprocalDoor.loc;
    }
    return [{ t: 'ChangeLevelAnimation', newLevel, oldLevel, newPosition }];
  }
  else
    return undefined;
}

// forceLocation is *relative* to the player.
function isBlockForceSuccess(player: Player, forceLocation: Point, forceTile: Tile): boolean {
  if (forceTile.t == 'side_breakable') {
    return player.combo != undefined
      && forceLocation.x != 0 && forceLocation.y == 0 // force is horizontal
      && player.combo.dir.x != 0 && player.combo.dir.y == 0 // motion is horizontal
      && player.combo.rep >= COMBO_THRESHOLD;
  }
  // By default, all forces work
  return true;
}

function getForceType(state: GameState, pos: Point): ForceType {
  const e = entityAtPoint(state, pos);
  if (e != undefined)
    return { t: 'entity', id: { t: 'mobileId', id: e.id } };
  return { t: 'tile', tile: tileOfGameState(state, pos) };
}

/**
 * Compute what a move does.
 * @param state The state before the move
 * @param move The player's move
 * @returns A list of {@link Animation}s that result from the move.
 *
 * The returned animations describe of the move's effect on the game
 * state. Applying each animation in order yields the next state.
 * The animations may, however, be presented to the user concurrently.
 *
 * FUTURE: Maybe allow a DAG of animations related by causal
 * dependency. tom7 suggested this based on experience with Escape.
 */
export function animateMove(state: GameState, move: Move): Animation[] {
  // A *physics move* is a move that results in a normal tick of game
  // physics. Here we dispense with some *non*-physics moves.
  if (move == 'reset' || state.player.dead)
    return [{ t: 'ResetAnimation' }];
  if (move == 'recenter')
    return [{ t: 'RecenterAnimation' }];
  // If our move results in passage through a door, that isn't a physics move.
  const doorPassAnim = getDoorPassAnim(state, move);
  if (doorPassAnim != undefined)
    return doorPassAnim;
  return animatePhysicsMoveWrapped(state, move);
}

function animatePhysicsMoveWrapped(state: GameState, move: MotiveMove): Animation[] {
  return [
    { t: 'EarlyGenericMoveAnimation' },
    ...animatePhysicsMove(state, move),
    { t: 'LateGenericMoveAnimation' },
  ];
}


function animatePhysicsMove(state: GameState, move: MotiveMove): Animation[] {
  const forcedBlocks: ForcedBlock[] = []
  const anims: Animation[] = [];

  const player = state.player;

  /* The position below our feet before movement */
  const belowBefore = vplus(player.pos, { x: 0, y: 1 });
  /* The tile in the position below our feet before movement */
  const tileBefore = tileOfGameState(state, belowBefore);
  /* Whether we were supported during the previous step */
  const supportedBefore = isSupportedInStateExcluding(state, player.pos, { t: 'player' }, PLAYER_WEIGHT);

  /* XXX Not totally convinced this is the right forced block logic. What if
  we're supported by ladder or water? */
  if (supportedBefore) {
    forcedBlocks.push(
      fblock(state, { pos: player.pos, impetus: { x: 0, y: 1 } }, { x: 0, y: 1 }, { x: 0, y: 0 })
    );
  }

  /* Whether we were in a "stable" state during the previous step */
  const stableBefore = supportedBefore || player.animState == 'player_wall'; // XXX is depending on anim_state fragile?

  function getRelSupport(rpos: Point): SupportData {
    return { rpos, forceType: getForceType(state, vadd(player.pos, rpos)) };
  }

  function getSupport(): SupportData | undefined {
    if (supportedBefore) return getRelSupport({ x: 0, y: 1 });
    if (player.animState == 'player_wall')
      return getRelSupport(player.flipState == 'left' ? { x: -1, y: 0 } : { x: 1, y: 0 });
  }

  const motive = motiveOfMove(move);
  const playerTickOutput = entityTick(state, {
    entity: { impetus: player.impetus, pos: player.pos },
    motive,
    support: getSupport()
  }, { t: 'player' });

  function flipStateOfMotive(motive: Point): Facing | null {
    if (motive.x < 0) return 'left';
    if (motive.x > 0) return 'right';
    return null;
  }

  const flipState = flipStateOfMotive(motive) || player.flipState;

  const nextPos = playerTickOutput.entity.pos;

  const entityNudges: { id: EntityId, impetus: Point }[] = [];
  playerTickOutput.forced.forEach(fb => {
    const pos = vplus(player.pos, fb.pos);
    switch (fb.forceType.t) {
      case 'tile':
        if (isBlockForceSuccess(player, fb.pos, tileOfGameState(state, pos)))
          anims.push(...forceBlock(state, pos, tileOfGameState(state, pos)));
        break;
      case 'entity':
        entityNudges.push({ id: fb.forceType.id, impetus: clamp(fb.force) });
        break;
    }
  });

  // XXX is there a more principled way of doing this?
  let stateForEntities = produce(state, s => {
    s.player.pos = playerTickOutput.entity.pos;
    s.player.impetus = playerTickOutput.entity.impetus;
  });

  getCurrentLevel(state).entities.forEach((entity) => {
    let motive = { x: 0, y: 0 };
    const nudge = entityNudges.find(({ id: idl }) => eqEntityId({ t: 'mobileId', id: entity.id }, idl));
    if (nudge != undefined) {
      motive = nudge.impetus;
    }
    const tout = entityTick(stateForEntities, {
      entity,
      motive,
      support: isSupportedInStateExcluding(stateForEntities, entity.pos, { t: 'mobileId', id: entity.id }, entityWeight(entity.etp)) ? getRelSupport({ x: 0, y: 1 }) : undefined,
    }, { t: 'mobileId', id: entity.id });
    anims.push({ t: 'EntityAnimation', id: entity.id, oldEntity: entity, newEntity: tout.entity });
    if (tout.posture == 'dead')
      anims.push({ t: 'EntityDeathAnimation', id: entity.id, oldEntity: entity });
  });

  // XXX should entity motion cause forced blocks? This seems a little
  // problematic as it would seem to cause convergence problems if
  // entities could force other entities in an uncontrolled way, but
  // maybe I'd like to let them force tiles.

  // I'm not sure how generally this will work, but it works for
  // predicting the next state of time-oscillating blocks.
  const nextTimeS = produce(state, s => { s.time++ });

  const tileAfter = tileOfGameState(nextTimeS, nextPos);
  const supportedAfter = isSupportedInStateExcluding(nextTimeS, nextPos, { t: 'player' }, PLAYER_WEIGHT);

  const dead = isDeadly(tileAfter) || playerTickOutput.posture == 'dead';

  let animState: PlayerSprite = 'player';
  if (playerTickOutput.posture == 'attachWall') {
    animState = 'player_wall';
  }
  else if (playerTickOutput.posture == 'crouch') {
    animState = 'player_crouch';
  }
  else {
    animState = supportedAfter ? 'player' : playerTickOutput.entity.impetus.y < 0 ? 'player_rise' : 'player_fall';
  }

  anims.push({ t: 'PlayerAnimation', pos: nextPos, animState, impetus: playerTickOutput.entity.impetus, flipState, dead });

  if (tileEq(tileAfter, { t: 'save_point' }))
    anims.push({ t: 'SavePointChangeAnimation', pos: nextPos });

  const item = getItem(tileAfter);
  if (item !== undefined)
    anims.push({ t: 'ItemGetAnimation', pos: nextPos, item });

  return anims;
}
