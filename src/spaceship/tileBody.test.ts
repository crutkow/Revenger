import { describe, expect, it } from 'vitest';
import type { TileLayout } from './blueprintTypes';
import {
  aliveCount,
  createTileState,
  hitTile,
  isShipLost,
  isTileAlive,
  tileAtPoint,
} from './tileBody';

const tile = (index: number, x: number, y: number, vital = false): TileLayout => ({
  index,
  x,
  y,
  w: 64,
  h: 64,
  hp: 1,
  vital,
});

const tiles = [tile(0, -64, 0), tile(1, 0, 0, true), tile(2, 64, 0)];

describe('tile state', () => {
  it('starts with every tile alive', () => {
    const state = createTileState(tiles);
    expect(aliveCount(state)).toBe(3);
    expect(isShipLost(state)).toBe(false);
  });

  it('destroys a tile with durability 1 on the first hit', () => {
    const state = createTileState(tiles);
    expect(hitTile(state, 0)).toBe(true);
    expect(isTileAlive(state, 0)).toBe(false);
    expect(aliveCount(state)).toBe(2);
  });

  it('ignores hits on a destroyed or unknown tile', () => {
    const state = createTileState(tiles);
    hitTile(state, 2);
    expect(hitTile(state, 2)).toBe(false);
    expect(hitTile(state, 9)).toBe(false);
    expect(aliveCount(state)).toBe(2);
  });

  it('loses the ship only when a vital tile is destroyed', () => {
    const state = createTileState(tiles);
    hitTile(state, 0);
    expect(isShipLost(state)).toBe(false);
    hitTile(state, 1);
    expect(isShipLost(state)).toBe(true);
  });
});

describe('tileAtPoint', () => {
  it('finds the tile that covers a point', () => {
    expect(tileAtPoint(tiles, { x: -10, y: 10 })).toBe(0);
    expect(tileAtPoint(tiles, { x: 0, y: 0 })).toBe(1);
    expect(tileAtPoint(tiles, { x: 100, y: 63 })).toBe(2);
  });

  it('returns undefined outside every tile', () => {
    expect(tileAtPoint(tiles, { x: 0, y: 64 })).toBeUndefined();
    expect(tileAtPoint(tiles, { x: -65, y: 0 })).toBeUndefined();
  });
});
