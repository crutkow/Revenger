import { describe, expect, it } from 'vitest';
import {
  crewFrame,
  crewRotation,
  crewState,
  createStatus,
  ejectToSpace,
  extinguish,
  ignite,
  kill,
  stepStatus,
  type CrewMotion,
  type FrameDurations,
  type VitalsConfig,
} from './crewState';

const config: VitalsConfig = {
  maxEnergy: 100,
  maxFocus: 100,
  energyDecayPerSec: 1,
  focusDecayPerSec: 2,
  dineRegenPerSec: 10,
  sleepRegenPerSec: 10,
  burnDeathMs: 3000,
};
const durations: FrameDurations = { walk: 100, work: 200, hover: 500 };
const still: CrewMotion = { moving: false, patrolling: false };

describe('stepStatus', () => {
  it('starts alive with full attributes', () => {
    expect(createStatus(config)).toMatchObject({ alive: true, energy: 100, focus: 100 });
  });

  it('drops energy and focus constantly', () => {
    const s = createStatus(config);
    stepStatus(s, 10_000, config);
    expect(s.energy).toBeCloseTo(90);
    expect(s.focus).toBeCloseTo(80);
  });

  it('replenishes energy while dining, focus keeps dropping', () => {
    const s = { ...createStatus(config), energy: 50 };
    stepStatus(s, 2000, config, 'dine');
    expect(s.energy).toBeCloseTo(70);
    expect(s.focus).toBeCloseTo(96);
  });

  it('replenishes focus while sleeping, capped at the maximum', () => {
    const s = { ...createStatus(config), focus: 95 };
    stepStatus(s, 2000, config, 'sleep');
    expect(s.focus).toBe(100);
    expect(s.energy).toBeCloseTo(98);
  });

  it('never goes below 0 and dies without energy', () => {
    const s = { ...createStatus(config), energy: 0.5, focus: 1 };
    stepStatus(s, 5000, config);
    expect(s.focus).toBe(0);
    expect(s.energy).toBe(0);
    expect(s).toMatchObject({ alive: false, condition: 'dead' });
  });

  it('does not change dead crew', () => {
    const s = createStatus(config);
    kill(s);
    stepStatus(s, 10_000, config, 'dine');
    expect(s).toMatchObject({ energy: 100, focus: 100 });
  });

  it('does not restore anything while on fire', () => {
    const s = { ...createStatus(config), energy: 50 };
    ignite(s);
    stepStatus(s, 1000, config, 'dine');
    expect(s.energy).toBeCloseTo(49);
  });

  it('burns to death after burnDeathMs', () => {
    const s = createStatus(config);
    ignite(s);
    stepStatus(s, 2000, config);
    expect(s.alive).toBe(true);
    stepStatus(s, 1000, config);
    expect(s).toMatchObject({ alive: false, condition: 'dead-burned' });
  });
});

describe('condition changes', () => {
  it('ignites and extinguishes', () => {
    const s = createStatus(config);
    ignite(s);
    expect(s.condition).toBe('on-fire');
    stepStatus(s, 1000, config);
    extinguish(s);
    expect(s).toMatchObject({ condition: 'normal', burnMs: 0 });
  });

  it('does not ignite the dead', () => {
    const s = createStatus(config);
    kill(s);
    ignite(s);
    expect(s.condition).toBe('dead');
  });

  it('kills a burning crew member as burned', () => {
    const s = createStatus(config);
    ignite(s);
    kill(s);
    expect(s).toMatchObject({ alive: false, condition: 'dead-burned' });
  });

  it('ejects into space', () => {
    const s = createStatus(config);
    ejectToSpace(s);
    expect(s).toMatchObject({ alive: false, condition: 'dead-in-space' });
  });
});

describe('crewState', () => {
  it('derives the state from condition and motion', () => {
    const s = createStatus(config);
    expect(crewState(s, still)).toBe('idle');
    expect(crewState(s, { moving: true, patrolling: false })).toBe('walking');
    expect(crewState(s, { moving: true, patrolling: true })).toBe('patrolling');
    expect(crewState(s, { ...still, role: 'pilot' })).toBe('interacting');
    expect(crewState(s, { ...still, activity: 'dine' })).toBe('interacting');
    expect(crewState(s, { ...still, activity: 'sleep' })).toBe('resting');
  });

  it('fire and death win over movement', () => {
    const s = createStatus(config);
    ignite(s);
    expect(crewState(s, { moving: true, patrolling: true })).toBe('on-fire');
    kill(s);
    expect(crewState(s, { moving: true, patrolling: true })).toBe('dead-burned');
    ejectToSpace(s);
    expect(crewState(s, still)).toBe('dead-in-space');
  });
});

describe('crewRotation', () => {
  it('turns the art, which faces down, towards the heading', () => {
    expect(crewRotation('idle', Math.PI / 2)).toBeCloseTo(0); // down
    expect(crewRotation('interacting', Math.PI)).toBeCloseTo(Math.PI / 2); // left
    expect(crewRotation('walking', 0)).toBeCloseTo(-Math.PI / 2); // right
    expect(crewRotation('interacting', -Math.PI / 2)).toBeCloseTo(-Math.PI); // up
  });

  it('keeps burning and dead crew upright', () => {
    expect(crewRotation('on-fire', 0)).toBe(0);
    expect(crewRotation('dead', 0)).toBe(0);
    expect(crewRotation('dead-in-space', 1)).toBe(0);
  });
});

describe('crewFrame', () => {
  it('maps states to frames', () => {
    expect(crewFrame('idle', 0, undefined, durations)).toBe('crew-member-idle');
    expect(crewFrame('resting', 0, undefined, durations)).toBe('crew-member-rest');
    expect(crewFrame('on-fire', 0, undefined, durations)).toBe('crew-member-on-fire');
    expect(crewFrame('dead', 0, undefined, durations)).toBe('crew-member-dead');
    expect(crewFrame('dead-burned', 0, undefined, durations)).toBe('crew-member-burned');
  });

  it('alternates walk frames', () => {
    expect(crewFrame('walking', 0, undefined, durations)).toBe('crew-member-walk-1');
    expect(crewFrame('patrolling', 100, undefined, durations)).toBe('crew-member-walk-2');
    expect(crewFrame('walking', 200, undefined, durations)).toBe('crew-member-walk-1');
  });

  it('shows the pilot sitting and others manipulating', () => {
    expect(crewFrame('interacting', 0, 'pilot', durations)).toBe('crew-member-sit');
    expect(crewFrame('interacting', 0, 'operator', durations)).toBe('crew-member-manipulate-1');
    expect(crewFrame('interacting', 200, 'engineer', durations)).toBe('crew-member-manipulate-2');
    expect(crewFrame('interacting', 200, undefined, durations)).toBe('crew-member-manipulate-2');
  });

  it('hovers between two frames when dead in space', () => {
    expect(crewFrame('dead-in-space', 0, undefined, durations)).toBe(
      'crew-member-dead-hovering-first',
    );
    expect(crewFrame('dead-in-space', 500, undefined, durations)).toBe(
      'crew-member-dead-hovering-second',
    );
  });
});
