import { describe, expect, it } from 'vitest';
import {
  countAttributes,
  drainEnergy,
  fireBlocker,
  flightBlocker,
  regenEnergy,
  trySpendEnergy,
} from './attributes';

describe('countAttributes', () => {
  it('counts the crew and every role', () => {
    const attributes = countAttributes(['pilot', 'operator', 'operator', 'engineer', undefined]);
    expect(attributes).toEqual({ crew: 5, pilots: 1, operators: 2, engineers: 1 });
  });

  it('counts crew without roles as crew only', () => {
    expect(countAttributes([undefined, undefined])).toEqual({
      crew: 2,
      pilots: 0,
      operators: 0,
      engineers: 0,
    });
  });

  it('handles an empty crew', () => {
    expect(countAttributes([]).crew).toBe(0);
  });
});

describe('energy', () => {
  it('regenerates per engineer and is capped', () => {
    expect(regenEnergy(10, 100, 2, 500, 12)).toBeCloseTo(22);
    expect(regenEnergy(95, 100, 3, 1000, 12)).toBe(100);
  });

  it('does not regenerate without engineers', () => {
    expect(regenEnergy(10, 100, 0, 1000, 12)).toBe(10);
  });

  it('drains down to 0 at most', () => {
    expect(drainEnergy(10, 4)).toBe(6);
    expect(drainEnergy(3, 4)).toBe(0);
  });

  it('spends only when it can pay the whole cost', () => {
    expect(trySpendEnergy(10, 5)).toBe(5);
    expect(trySpendEnergy(5, 5)).toBe(0);
    expect(trySpendEnergy(4, 5)).toBeUndefined();
  });
});

describe('blockers', () => {
  const none = { crew: 3, pilots: 0, operators: 0, engineers: 0 };

  it('needs a pilot and energy to fly', () => {
    expect(flightBlocker(none, 50)).toBe('NO PILOT');
    expect(flightBlocker({ ...none, pilots: 1 }, 0)).toBe('NO ENERGY');
    expect(flightBlocker({ ...none, pilots: 1 }, 1)).toBeUndefined();
  });

  it('needs an operator and the energy of one shot to fire', () => {
    expect(fireBlocker(none, 50, 5)).toBe('NO OPERATOR');
    expect(fireBlocker({ ...none, operators: 1 }, 4, 5)).toBe('NO ENERGY');
    expect(fireBlocker({ ...none, operators: 1 }, 5, 5)).toBeUndefined();
  });
});
