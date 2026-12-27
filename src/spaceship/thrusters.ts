import type { ThrusterLayout } from './blueprintTypes';

/**
 * Thruster forces (issue #15). Pure logic, no Phaser. Every working thruster that fires adds
 * its own force to the ship:
 *
 * - `forward` thrusters accelerate the ship along its nose.
 * - `maneuver-*` thrusters sit on the sides of the ship, behind its centre of mass, and push
 *   it sideways: the right one pushes left (strafe left) and swings the nose to the right
 *   (turn right), the left one the other way round. They only strafe up to a low speed
 *   (`maxStrafeSpeed`), so they steer the ship but do not accelerate it.
 *
 * A thruster on a destroyed tile (issue #14) does not work.
 */
export interface ThrustInput {
  /** Fire the forward thrusters. */
  forward: boolean;
  /** `1` = turn right (clockwise), `-1` = turn left. */
  turn: -1 | 0 | 1;
  /** `1` = move to the right, `-1` = move to the left (sideways, the nose does not turn). */
  strafe: -1 | 0 | 1;
}

export interface ThrustParams {
  /** Acceleration of one forward thruster in px/s^2. */
  forwardAccel: number;
  /** Sideways acceleration of one maneuver thruster in px/s^2. */
  strafeAccel: number;
  /** Angular acceleration of one maneuver thruster in deg/s^2. */
  turnAccel: number;
  /** A maneuver thruster stops pushing sideways above this sideways speed in px/s. */
  maxStrafeSpeed: number;
}

export interface ThrustResult {
  /** Acceleration along the nose in px/s^2. */
  forward: number;
  /** Acceleration to the right of the ship in px/s^2 (negative = left). */
  strafe: number;
  /** Angular acceleration in deg/s^2 (positive = clockwise). */
  turn: number;
  /** For every thruster of the layout: does it fire now? */
  fired: boolean[];
  /** Number of firing thrusters. */
  firing: number;
}

export function computeThrust(
  input: ThrustInput,
  thrusters: readonly ThrusterLayout[],
  isTileAlive: (tile: number) => boolean,
  /** Current speed to the right of the ship in px/s (negative = left). */
  sidewaysSpeed: number,
  params: ThrustParams,
): ThrustResult {
  const result: ThrustResult = { forward: 0, strafe: 0, turn: 0, fired: [], firing: 0 };

  const strafeAllowed =
    input.strafe > 0
      ? sidewaysSpeed < params.maxStrafeSpeed
      : input.strafe < 0
        ? sidewaysSpeed > -params.maxStrafeSpeed
        : false;

  for (const thruster of thrusters) {
    let fires = false;
    if (isTileAlive(thruster.tile)) {
      if (thruster.kind === 'forward') {
        if (input.forward) {
          result.forward += params.forwardAccel;
          fires = true;
        }
      } else {
        // The left thruster pushes right and swings the nose left, the right one the reverse.
        const side = thruster.kind === 'maneuver-left' ? 1 : -1;
        if (strafeAllowed && input.strafe === side) {
          result.strafe += side * params.strafeAccel;
          fires = true;
        }
        if (input.turn === -side) {
          result.turn += input.turn * params.turnAccel;
          fires = true;
        }
      }
    }
    result.fired.push(fires);
    if (fires) result.firing += 1;
  }
  return result;
}
