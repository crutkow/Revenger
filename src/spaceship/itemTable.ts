import type { CrewRole, Facing, NodePoint, PxPoint, ThrusterKind } from './blueprintTypes';
import type { CrewActivity } from './crewState';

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
  /**
   * Flame sprite shown while the thruster fires. `offset` is relative to the item centre. The art
   * points down; `rotation` (radians, clockwise) and `scale` adapt it for side thrusters.
   */
  flame?: { frame: string; offset: PxPoint; rotation?: number; scale?: number };
  /**
   * Outer items only (issue #15): this item is a thruster. `forward` thrusters accelerate the ship,
   * `maneuver-*` thrusters (on the left / right side of the ship) rotate and strafe it.
   */
  thruster?: ThrusterKind;
  /** The tile with this item is vital (issue #14): when it is destroyed the ship is lost. */
  vital?: boolean;
  /** Where bullets leave the item, relative to the item centre (nose pointing up). */
  muzzle?: PxPoint;
  /**
   * Inner items only (issue #10): nodes the item occupies, as offsets in nodes from the anchor
   * node. Crew cannot walk on an occupied node. Empty or missing = the item occupies no node
   * (e.g. a chair). The anchor is the middle node of the tile for `tile` placement (so offsets
   * are -1..1 there) and the `node` itself for `node` placement.
   */
  occupies?: readonly NodePoint[];
  /**
   * Inner items only (issue #10): the one node where crew interacts with the item, as an offset
   * in nodes from the anchor node, and the direction the crew member faces there. The node lies
   * on the item or next to it (also diagonally) and is never occupied. Every item has its own
   * interaction node.
   */
  interaction?: InteractionSpec;
  /**
   * Role (issue #11) of a crew member standing at the interaction node. Missing = the item
   * gives no role (bed, dining table).
   */
  role?: CrewRole;
  /**
   * Activity (issue #12) of a crew member at the interaction node: `dine` restores energy,
   * `sleep` restores focus.
   */
  activity?: CrewActivity;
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
    activity: 'sleep',
  },
  // Pilot's seat with the monitor in one sprite (36x50). The monitor occupies the top row of
  // nodes, the pilot sits on the middle node and faces the monitor.
  'bridge-seat-with-monitor': {
    frame: 'inner-bridge-seat-with-monitor',
    kind: 'inner',
    offset: { x: 0, y: -1 },
    occupies: [
      { x: -1, y: -1 },
      { x: 0, y: -1 },
      { x: 1, y: -1 },
    ],
    interaction: { x: 0, y: 0, facing: 'up' },
    role: 'pilot',
    vital: true,
  },
  'bridge-console-left': {
    frame: 'inner-bridge-console-corner-bottom-left',
    kind: 'inner',
    offset: { x: -17, y: 18 },
    occupies: [{ x: -1, y: 1 }],
    interaction: { x: 0, y: 0, facing: 'down-left' },
    role: 'operator',
  },
  'bridge-console-right': {
    frame: 'inner-bridge-console-corner-bottom-right',
    kind: 'inner',
    offset: { x: 17, y: 18 },
    occupies: [{ x: 1, y: 1 }],
    interaction: { x: 0, y: 0, facing: 'down-right' },
    role: 'operator',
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
    activity: 'dine',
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
    activity: 'dine',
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
    role: 'engineer',
  },

  // Outer items
  'thruster-forward': {
    frame: 'outer-thruster-forward',
    kind: 'outer',
    offset: { x: 0, y: 0 },
    flame: { frame: 'outer-thruster-flame', offset: { x: 0, y: 46 } },
    thruster: 'forward',
  },
  // Maneuver thrusters reuse the flame, turned to point outwards and scaled down.
  'thruster-maneuver-left': {
    frame: 'outer-thruster-maneuver-left',
    kind: 'outer',
    offset: { x: 0, y: 0 },
    flame: {
      frame: 'outer-thruster-flame',
      offset: { x: -38, y: 0 },
      rotation: Math.PI / 2,
      scale: 0.7,
    },
    thruster: 'maneuver-left',
  },
  'thruster-maneuver-right': {
    frame: 'outer-thruster-maneuver-right',
    kind: 'outer',
    offset: { x: 0, y: 0 },
    flame: {
      frame: 'outer-thruster-flame',
      offset: { x: 38, y: 0 },
      rotation: -Math.PI / 2,
      scale: 0.7,
    },
    thruster: 'maneuver-right',
  },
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
