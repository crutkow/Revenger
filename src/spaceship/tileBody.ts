import type { PxPoint, TileLayout } from './blueprintTypes';

/**
 * Durability of the platform tiles (issue #14). The tiles are the physical body of the ship:
 * an asteroid that hits the ship hits one specific tile. Pure logic, no Phaser.
 */
export interface TileState {
  /** Remaining hits per tile, same order as `SpaceshipLayout.tiles`. */
  readonly hp: number[];
  readonly vital: readonly boolean[];
}

export function createTileState(tiles: readonly TileLayout[]): TileState {
  return { hp: tiles.map((tile) => tile.hp), vital: tiles.map((tile) => tile.vital) };
}

export function isTileAlive(state: TileState, index: number): boolean {
  return (state.hp[index] ?? 0) > 0;
}

export function aliveCount(state: TileState): number {
  return state.hp.filter((hp) => hp > 0).length;
}

/**
 * Applies one hit. Returns true when this hit destroyed the tile; a tile that is already
 * destroyed (or does not exist) is not hit again.
 */
export function hitTile(state: TileState, index: number): boolean {
  const hp = state.hp[index];
  if (hp === undefined || hp <= 0) return false;
  state.hp[index] = hp - 1;
  return hp - 1 <= 0;
}

/** True when a vital tile is destroyed: the ship is lost. */
export function isShipLost(state: TileState): boolean {
  return state.hp.some((hp, index) => hp <= 0 && state.vital[index]);
}

/** Index of the tile that covers a point (pixels relative to the pivot), or undefined. */
export function tileAtPoint(tiles: readonly TileLayout[], point: PxPoint): number | undefined {
  return tiles.find(
    (t) => point.x >= t.x && point.x < t.x + t.w && point.y >= t.y && point.y < t.y + t.h,
  )?.index;
}
