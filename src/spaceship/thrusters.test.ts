import { describe, expect, it } from 'vitest';
import type { ThrusterLayout } from './blueprintTypes';
import { computeThrust, type ThrustInput, type ThrustParams } from './thrusters';

const params: ThrustParams = {
  forwardAccel: 200,
  strafeAccel: 100,
  turnAccel: 500,
  maxStrafeSpeed: 80,
};

// Tiles: 0 left maneuver, 1 right maneuver, 2 and 3 forward.
const thrusters: ThrusterLayout[] = [
  { kind: 'maneuver-left', tile: 0, x: -150, y: 30 },
  { kind: 'maneuver-right', tile: 1, x: 150, y: 30 },
  { kind: 'forward', tile: 2, x: -60, y: 100 },
  { kind: 'forward', tile: 3, x: 60, y: 100 },
];

const idle: ThrustInput = { forward: false, turn: 0, strafe: 0 };
const allAlive = (): boolean => true;

describe('computeThrust', () => {
  it('fires nothing without input', () => {
    const r = computeThrust(idle, thrusters, allAlive, 0, params);
    expect(r).toMatchObject({ forward: 0, strafe: 0, turn: 0, firing: 0 });
    expect(r.fired).toEqual([false, false, false, false]);
  });

  it('adds the force of every working forward thruster', () => {
    const r = computeThrust({ ...idle, forward: true }, thrusters, allAlive, 0, params);
    expect(r.forward).toBe(400);
    expect(r.fired).toEqual([false, false, true, true]);
    expect(r.firing).toBe(2);
  });

  it('loses half of the forward force when one forward thruster is destroyed', () => {
    const r = computeThrust({ ...idle, forward: true }, thrusters, (t) => t !== 3, 0, params);
    expect(r.forward).toBe(200);
    expect(r.fired).toEqual([false, false, true, false]);
  });

  it('turns right with the right maneuver thruster, without moving the ship', () => {
    const r = computeThrust({ ...idle, turn: 1 }, thrusters, allAlive, 0, params);
    expect(r.turn).toBe(500);
    expect(r.strafe).toBe(0);
    expect(r.forward).toBe(0);
    expect(r.fired).toEqual([false, true, false, false]);
  });

  it('turns left with the left maneuver thruster', () => {
    const r = computeThrust({ ...idle, turn: -1 }, thrusters, allAlive, 0, params);
    expect(r.turn).toBe(-500);
    expect(r.fired).toEqual([true, false, false, false]);
  });

  it('strafes right with the left thruster and left with the right one', () => {
    const right = computeThrust({ ...idle, strafe: 1 }, thrusters, allAlive, 0, params);
    expect(right.strafe).toBe(100);
    expect(right.turn).toBe(0);
    expect(right.fired).toEqual([true, false, false, false]);

    const left = computeThrust({ ...idle, strafe: -1 }, thrusters, allAlive, 0, params);
    expect(left.strafe).toBe(-100);
    expect(left.fired).toEqual([false, true, false, false]);
  });

  it('counts one thruster once when it strafes and turns at the same time', () => {
    const r = computeThrust({ ...idle, strafe: -1, turn: 1 }, thrusters, allAlive, 0, params);
    expect(r).toMatchObject({ strafe: -100, turn: 500, firing: 1 });
  });

  it('does not strafe above the strafe speed limit, but still turns', () => {
    const fast = computeThrust({ ...idle, strafe: 1, turn: -1 }, thrusters, allAlive, 80, params);
    expect(fast.strafe).toBe(0);
    expect(fast.turn).toBe(-500);

    // Slowing down against the drift is always possible.
    const brake = computeThrust({ ...idle, strafe: -1 }, thrusters, allAlive, 200, params);
    expect(brake.strafe).toBe(-100);
  });

  it('does nothing for a maneuver thruster on a destroyed tile', () => {
    const r = computeThrust({ ...idle, turn: 1 }, thrusters, (t) => t !== 1, 0, params);
    expect(r).toMatchObject({ turn: 0, firing: 0 });
  });
});
