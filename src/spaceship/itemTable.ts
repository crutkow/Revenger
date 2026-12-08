import type { Facing, NodePoint, PxPoint } from './blueprintTypes';

/** Where crew interacts with an item, see `ItemType.interaction`. */
export interface InteractionSpec extends NodePoint {
  /** Direction the crew member faces there: towards the item, also diagonally. */
  facing: Facing;
}

export interface ItemType {
  /** Frame name in `poer_atlas.json`. */
  frame: string;
  /** `inner` items need a tile fully inside the hull, `outer` items a tile fully outside. */
  kind: 'inner' | 'outer';
  /** Fixed position of the sprite centre relative to the tile centre, in pixels. */
  offset: PxPoint;
  /** Flame sprite shown while thrusting. `offset` is relative to the item centre. */
  flame?: { frame: string; offset: PxPoint };
  /** Where bullets leave the item, relative to the item centre (nose pointing up). */
  muzzle?: PxPoint;
  /**
   * Inner items only (issue #10): nodes the item occupies, as offsets in nodes from the anchor
   * node. Crew cannot walk on an occupied node. Empty or missing = the item occupies no node
   * (e.g. a seat: the crew member sits on it). The anchor is the middle node of the tile for
   * `tile` placement (so offsets are -1..1 there) and the `node` itself for `node` placement.
   */
  occupies?: readonly NodePoint[];
  /**
   * Inner items only (issue #10): the one node where crew interacts with the item, as an offset
   * in nodes from the anchor node, and the direction the crew member faces there. The node lies
   * on the item or next to it (also diagonally) and is never occupied. Several items may use the
   * same node (the pilot uses the seat and the monitor from one node).
   */
  interaction?: InteractionSpec;
}

/**
 * Item types a blueprint can use. A tile is 64x64 px (-32..32 around its centre);
 * leave about 4 px at the tile edge for the walls that sit on the grid lines.
 */
export const ITEM_TYPES: Readonly<Record<string, ItemType>> = {
  // Inner items
  bed: {
    frame: 'inner-cabin-bed',
    kind: 'inner',
    offset: { x: -10, y: 0 },
    occupies: [
      { x: -1, y: -1 },
      { x: -1, y: 0 },
      { x: -1, y: 1 },
    ],
    interaction: { x: 0, y: 0, facing: 'left' },
  },
  // The crew member sits on the seat: it occupies no node. Seat and monitor share one
  // interaction node, the pilot uses both at once.
  'bridge-seat': {
    frame: 'inner-bridge-seat-main',
    kind: 'inner',
    offset: { x: 0, y: 8 },
    interaction: { x: 0, y: 0, facing: 'up' },
  },
  'bridge-monitor': {
    frame: 'inner-bridge-monitor',
    kind: 'inner',
    offset: { x: 0, y: -20 },
    occupies: [
      { x: -1, y: -1 },
      { x: 0, y: -1 },
      { x: 1, y: -1 },
    ],
    interaction: { x: 0, y: 0, facing: 'up' },
  },
  'bridge-console-left': {
    frame: 'inner-bridge-console-corner-bottom-left',
    kind: 'inner',
    offset: { x: -17, y: 18 },
    occupies: [{ x: -1, y: 1 }],
    interaction: { x: 0, y: 0, facing: 'down-left' },
  },
  'bridge-console-right': {
    frame: 'inner-bridge-console-corner-bottom-right',
    kind: 'inner',
    offset: { x: 17, y: 18 },
    occupies: [{ x: 1, y: 1 }],
    interaction: { x: 0, y: 0, facing: 'down-right' },
  },
  'messhall-dining-left': {
    frame: 'inner-messhall-dining-left',
    kind: 'inner',
    offset: { x: 0, y: 0 },
    occupies: [
      { x: 0, y: -1 },
      { x: 0, y: 0 },
      { x: 0, y: 1 },
    ],
    interaction: { x: 1, y: 0, facing: 'left' },
  },
  'messhall-dining-right': {
    frame: 'inner-messhall-dining-right',
    kind: 'inner',
    offset: { x: 5, y: 0 },
    occupies: [
      { x: 0, y: -1 },
      { x: 0, y: 0 },
      { x: 0, y: 1 },
    ],
    interaction: { x: -1, y: 0, facing: 'right' },
  },
  'engine-room': {
    frame: 'inner-engine-room-main',
    kind: 'inner',
    offset: { x: 0, y: 10 },
    occupies: [
      { x: -1, y: 0 },
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: -1, y: 1 },
      { x: 0, y: 1 },
      { x: 1, y: 1 },
    ],
    interaction: { x: 0, y: -1, facing: 'down' },
  },

  // Outer items
  'thruster-main': {
    frame: 'outer-thruster-main',
    kind: 'outer',
    offset: { x: 0, y: 0 },
    flame: { frame: 'outer-thruster-flame', offset: { x: 0, y: 46 } },
  },
  'thruster-left': { frame: 'outer-thruster-left', kind: 'outer', offset: { x: 0, y: 0 } },
  'thruster-right': { frame: 'outer-thruster-right', kind: 'outer', offset: { x: 0, y: 0 } },
  turret: {
    frame: 'outer-torret',
    kind: 'outer',
    offset: { x: 0, y: 0 },
    muzzle: { x: 0, y: -23 },
  },
  cannon: {
    frame: 'outer-cannon',
    kind: 'outer',
    offset: { x: 0, y: 0 },
    muzzle: { x: 0, y: -31 },
  },
};
