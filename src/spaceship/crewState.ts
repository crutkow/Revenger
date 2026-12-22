import type { CrewRole } from './blueprintTypes';

/**
 * Pure crew member attributes and states (issue #12). No Phaser here.
 *
 * Attributes: `alive`, `energy` and `focus`. Energy and focus drop constantly. Energy is
 * replenished by dining in the messhall, focus by sleeping in a cabin bed. A crew member with
 * no energy left dies.
 *
 * The state (`CrewStateName`) is derived from the attributes, the condition (fire, death) and
 * what the crew member does (`CrewMotion`); it selects the animation frames.
 */

/** What a crew member does at an item: dining restores energy, sleeping restores focus. */
export type CrewActivity = 'dine' | 'sleep';

/** Physical condition. The `dead-*` conditions say how the crew member died. */
export type CrewCondition = 'normal' | 'on-fire' | 'dead' | 'dead-burned' | 'dead-in-space';

export interface CrewStatus {
  alive: boolean;
  energy: number;
  focus: number;
  condition: CrewCondition;
  /** Time spent on fire, in ms. Reset when the fire goes out. */
  burnMs: number;
}

/** Tuning of `stepStatus`. All rates are per second. */
export interface VitalsConfig {
  maxEnergy: number;
  maxFocus: number;
  energyDecayPerSec: number;
  focusDecayPerSec: number;
  /** Energy regained per second while dining (replaces the decay). */
  dineRegenPerSec: number;
  /** Focus regained per second while sleeping (replaces the decay). */
  sleepRegenPerSec: number;
  /** A crew member that burns this long dies burned. */
  burnDeathMs: number;
}

export function createStatus(config: Pick<VitalsConfig, 'maxEnergy' | 'maxFocus'>): CrewStatus {
  return {
    alive: true,
    energy: config.maxEnergy,
    focus: config.maxFocus,
    condition: 'normal',
    burnMs: 0,
  };
}

const clamp = (value: number, max: number): number => Math.min(max, Math.max(0, value));

/**
 * Advances the attributes by `dtMs`. Dead crew does not change. `activity` is what the crew
 * member does right now (only counts when it is not on fire).
 */
export function stepStatus(
  status: CrewStatus,
  dtMs: number,
  config: VitalsConfig,
  activity?: CrewActivity,
): void {
  if (!status.alive) return;
  const sec = dtMs / 1000;
  const calm = status.condition === 'normal';

  const energyRate =
    calm && activity === 'dine' ? config.dineRegenPerSec : -config.energyDecayPerSec;
  const focusRate =
    calm && activity === 'sleep' ? config.sleepRegenPerSec : -config.focusDecayPerSec;
  status.energy = clamp(status.energy + energyRate * sec, config.maxEnergy);
  status.focus = clamp(status.focus + focusRate * sec, config.maxFocus);

  if (status.condition === 'on-fire') {
    status.burnMs += dtMs;
    if (status.burnMs >= config.burnDeathMs) kill(status);
  }
  if (status.alive && status.energy <= 0) kill(status);
}

/** Sets the crew member on fire. Only a living crew member that does not burn yet. */
export function ignite(status: CrewStatus): void {
  if (!status.alive || status.condition !== 'normal') return;
  status.condition = 'on-fire';
  status.burnMs = 0;
}

/** Puts the fire out. */
export function extinguish(status: CrewStatus): void {
  if (status.condition !== 'on-fire') return;
  status.condition = 'normal';
  status.burnMs = 0;
}

/** Kills the crew member: burned when it was on fire, otherwise plain dead. */
export function kill(status: CrewStatus): void {
  if (!status.alive) return;
  status.alive = false;
  status.condition = status.condition === 'on-fire' ? 'dead-burned' : 'dead';
}

/** Throws the crew member out into space: dead and floating there. */
export function ejectToSpace(status: CrewStatus): void {
  status.alive = false;
  status.condition = 'dead-in-space';
}

export type CrewStateName =
  | 'idle'
  | 'walking'
  | 'patrolling'
  | 'interacting'
  | 'resting'
  | 'on-fire'
  | 'dead'
  | 'dead-burned'
  | 'dead-in-space';

/** What the crew member does, apart from its condition. */
export interface CrewMotion {
  /** True while it moves. */
  moving: boolean;
  /** `patrol` = placeholder patrol path, otherwise it walks to a station (issue #11). */
  patrolling: boolean;
  /** Set while it uses an item that restores an attribute (not while it moves). */
  activity?: CrewActivity;
  /** Role at a station, set once it stands there. */
  role?: CrewRole;
}

/** The state of a crew member. Death and fire come first, then what it does. */
export function crewState(status: CrewStatus, motion: CrewMotion): CrewStateName {
  if (status.condition !== 'normal') return status.condition;
  if (motion.moving) return motion.patrolling ? 'patrolling' : 'walking';
  if (motion.activity === 'sleep') return 'resting';
  if (motion.activity === 'dine' || motion.role) return 'interacting';
  return 'idle';
}

/** Frame names in `poer_atlas.json`. The art faces down (+y) at rotation 0. */
export const CREW_FRAME_SETS = {
  idle: ['crew-member-idle'],
  walking: ['crew-member-walk-1', 'crew-member-walk-2'],
  patrolling: ['crew-member-walk-1', 'crew-member-walk-2'],
  interacting: ['crew-member-manipulate-1', 'crew-member-manipulate-2'],
  resting: ['crew-member-rest'],
  'on-fire': ['crew-member-on-fire'],
  dead: ['crew-member-dead'],
  'dead-burned': ['crew-member-burned'],
  'dead-in-space': ['crew-member-dead-hovering-first', 'crew-member-dead-hovering-second'],
} as const satisfies Record<CrewStateName, readonly string[]>;

/** The pilot sits at the seat instead of manipulating something. */
export const CREW_SIT_FRAME = 'crew-member-sit';

/** Duration of one animation frame, in ms, per kind of animation. */
export interface FrameDurations {
  walk: number;
  work: number;
  hover: number;
}

/**
 * Frame to show for a state. `clockMs` is the time since the state began, so the animation
 * always starts with its first frame.
 */
export function crewFrame(
  state: CrewStateName,
  clockMs: number,
  role: CrewRole | undefined,
  durations: FrameDurations,
): string {
  if (state === 'interacting' && role === 'pilot') return CREW_SIT_FRAME;
  const frames: readonly string[] = CREW_FRAME_SETS[state];
  const frameMs =
    state === 'walking' || state === 'patrolling'
      ? durations.walk
      : state === 'dead-in-space'
        ? durations.hover
        : durations.work;
  const index = Math.floor(Math.max(0, clockMs) / frameMs) % frames.length;
  return frames[index] ?? CREW_FRAME_SETS.idle[0];
}

/**
 * Sprite rotation (radians) for a crew member heading `heading` (math angle, 0 = +x, y down).
 * The art faces down (+y) at rotation 0. Burning and dead crew stays upright.
 */
export function crewRotation(state: CrewStateName, heading: number): number {
  if (state === 'on-fire' || isDeadState(state)) return 0;
  return heading - Math.PI / 2;
}

/** True for the three dead states. */
export function isDeadState(state: CrewStateName): boolean {
  return state === 'dead' || state === 'dead-burned' || state === 'dead-in-space';
}
