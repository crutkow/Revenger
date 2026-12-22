import type { CrewRole } from './blueprintTypes';

/**
 * Pure spaceship attribute logic (issue #11). No Phaser here.
 *
 * Crew has no fixed profession: a crew member is a pilot, operator or engineer only while it
 * interacts with a matching item (see `ITEM_TYPES`), otherwise it counts as plain crew.
 */

export interface CrewAttributes {
  /** All crew on board. */
  crew: number;
  /** Crew that sits at a seat with a monitor. */
  pilots: number;
  /** Crew that works at a console. */
  operators: number;
  /** Crew that works at the engine room. */
  engineers: number;
}

/** Counts the crew and its roles. `undefined` = a crew member without a role. */
export function countAttributes(roles: readonly (CrewRole | undefined)[]): CrewAttributes {
  const attributes: CrewAttributes = { crew: roles.length, pilots: 0, operators: 0, engineers: 0 };
  for (const role of roles) {
    if (role === 'pilot') attributes.pilots += 1;
    else if (role === 'operator') attributes.operators += 1;
    else if (role === 'engineer') attributes.engineers += 1;
  }
  return attributes;
}

/** Energy after `dtMs` of regeneration, capped at `max`. Every engineer adds `perEngineerPerSec`. */
export function regenEnergy(
  energy: number,
  max: number,
  engineers: number,
  dtMs: number,
  perEngineerPerSec: number,
): number {
  return Math.min(max, energy + (engineers * perEngineerPerSec * dtMs) / 1000);
}

/** Energy after draining `amount`, never below 0. */
export function drainEnergy(energy: number, amount: number): number {
  return Math.max(0, energy - amount);
}

/** Energy left after paying `cost`, or `undefined` when there is not enough energy. */
export function trySpendEnergy(energy: number, cost: number): number | undefined {
  return energy >= cost ? energy - cost : undefined;
}

/** Why an action is not possible, shown in the HUD. */
export type Blocker = 'NO PILOT' | 'NO OPERATOR' | 'NO ENERGY';

/**
 * Thrust and steering need a pilot and some energy. Returns the reason that stops them, or
 * `undefined` when they work.
 */
export function flightBlocker(attributes: CrewAttributes, energy: number): Blocker | undefined {
  if (attributes.pilots === 0) return 'NO PILOT';
  if (energy <= 0) return 'NO ENERGY';
  return undefined;
}

/** Shooting needs an operator and the energy for one shot. */
export function fireBlocker(
  attributes: CrewAttributes,
  energy: number,
  energyPerShot: number,
): Blocker | undefined {
  if (attributes.operators === 0) return 'NO OPERATOR';
  if (energy < energyPerShot) return 'NO ENERGY';
  return undefined;
}
