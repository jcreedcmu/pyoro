import { FULL_IMPETUS } from '../src/core/constants';
import { boxTile, dynamicOfTile, emptyTile, mapPointMap, PointMap } from '../src/core/layer';
import { _putTileInGameStateInitOverlay, getAllLevels } from '../src/model';
import { renderGameAnims } from '../src/core/game-animation';
import { executeMove, motionTestPasses, motionTestSuite, testInitialGameState } from '../src/test-motion';
import { GameState, init_player } from '../src/core/game-state';
import { Tile, DynamicTile } from '../src/core/types';
import { Move } from '../src/types';
import { getVerticalImpetus } from '../src/player-accessors';
import { LevelData, mkLevel } from '../src/core/level';
import { allLevels } from '../src/level-data';
import { tileOfGameState } from '../src/core/board';


describe('Motion rules', () => {
  motionTestSuite.forEach(mtest => {
    it(mtest.description, () => {
      expect(motionTestPasses(mtest)).toBe(true);
    });
  });
});

describe('State', () => {
  it('should be impetus-neutral while climbing ladder', () => {
    let m = testInitialGameState('_test11');
    m = executeMove(m, 'up');
    const player = m.player;
    expect(player.impetus).toEqual({ x: 0, y: 0 });
  });

  it('should disallow narrow diagonal moves', () => {
    let m = testInitialGameState('_test4');
    m = executeMove(m, 'up');
    {
      const player = m.player;
      expect(player.animState).toBe("player_rise");
      expect(player.flipState).toBe('right');
      expect(player.pos).toEqual({ x: 0, y: -1 });
      expect(getVerticalImpetus(player)).toBe(1 - FULL_IMPETUS);
    }
    m = executeMove(m, 'up');

    {
      const player = m.player;
      expect(player.animState).toBe("player_rise");
      expect(player.flipState).toBe('right');
      expect(player.pos).toEqual({ x: 0, y: -2 });
      expect(getVerticalImpetus(player)).toBe(2 - FULL_IMPETUS);
    }
    m = executeMove(m, 'up-left');

    {
      const player = m.player;
      expect(player.animState).toBe("player_fall");
      expect(player.flipState).toBe('left');
      expect(player.pos).toEqual({ x: 0, y: -1 });
      expect(getVerticalImpetus(player)).toBe(0);
    }
  });

  it('should disallow horizontally constrained diagonal moves', () => {
    let m = testInitialGameState('_test2');
    m = executeMove(m, 'up-left');

    const player = m.player;
    expect(player.animState).toBe("player_fall");
    expect(player.flipState).toBe('left');
    expect(player.pos).toEqual({ x: -1, y: 0 });
    expect(getVerticalImpetus(player)).toBe(0);

  });

  it('should allow jumping and breaking ice bricks if there is enough impetus', () => {
    let m = testInitialGameState('_test5');

    m = executeMove(m, 'up');
    m = executeMove(m, 'up');
    m = executeMove(m, 'up');
    expect(tileOfGameState(m, { x: 0, y: -4 })).toEqual({ t: 'fragile_box' });
    m = executeMove(m, 'up');
    expect(tileOfGameState(m, { x: 0, y: -4 })).toEqual(emptyTile());
  });

  it('should allow recentering', () => {
    let m = testInitialGameState('_test1');
    m = executeMove(m, 'recenter');
    m = executeMove(m, 'left');
  });
});

describe('getAllLevels', () => {
  it('should filter out empties', () => {
    let s = testInitialGameState('_test1');
    s = _putTileInGameStateInitOverlay(s, { x: 0, y: 1 }, dynamicOfTile(emptyTile())); // delete the existing box
    const expected1: Record<string, LevelData> = {
      start: {
        initOverlay: { tiles: {} },
        boundRect: { min: { x: -1, y: -1 }, max: { x: 1, y: 2 } },
        busState: { red: false, green: false, blue: false },
        playerStart: { x: 0, y: 0 },
      }
    };
    expect(getAllLevels({ start: s.levelData })).toEqual(expected1);
    s = _putTileInGameStateInitOverlay(s, { x: 0, y: 2 }, dynamicOfTile(boxTile())); // add some box
    s = _putTileInGameStateInitOverlay(s, { x: 0, y: 0 }, dynamicOfTile(emptyTile())); // add another spurious empty
    const expected2: Record<string, LevelData> = {
      start: {
        initOverlay: { tiles: { '0,2': dynamicOfTile(boxTile()) } },
        boundRect: { min: { x: -1, y: -1 }, max: { x: 1, y: 2 } },
        busState: { red: false, green: false, blue: false },
        playerStart: { x: 0, y: 0 },
      }
    };
    expect(getAllLevels({ start: s.levelData })).toEqual(expected2);
  });
});
