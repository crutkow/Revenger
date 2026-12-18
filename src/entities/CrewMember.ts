import type Phaser from 'phaser';
import { Gameplay } from '@/config/constants';
import type { CrewRole, PxPoint } from '@/spaceship/blueprintTypes';
import { createWalker, startRoute, stepRoute, stepWalker } from '@/spaceship/crew';
import {
  createStatus,
  crewFrame,
  crewRotation,
  crewState,
  ejectToSpace,
  extinguish,
  ignite,
  kill,
  stepStatus,
  type CrewActivity,
  type CrewStateName,
  type FrameDurations,
  type VitalsConfig,
} from '@/spaceship/crewState';

/** Where a crew member works: its role and the direction it faces there (math angle, radians). */
export interface CrewStation {
  role: CrewRole;
  heading: number;
}

type CrewMode = 'patrol' | 'route' | 'station';

const VITALS: VitalsConfig = {
  maxEnergy: Gameplay.crewMaxEnergy,
  maxFocus: Gameplay.crewMaxFocus,
  energyDecayPerSec: Gameplay.crewEnergyDecayPerSec,
  focusDecayPerSec: Gameplay.crewFocusDecayPerSec,
  dineRegenPerSec: Gameplay.crewDineRegenPerSec,
  sleepRegenPerSec: Gameplay.crewSleepRegenPerSec,
  burnDeathMs: Gameplay.crewBurnDeathMs,
};

const FRAME_DURATIONS: FrameDurations = {
  walk: Gameplay.crewStepFrameMs,
  work: Gameplay.crewWorkFrameMs,
  hover: Gameplay.crewHoverFrameMs,
};

/**
 * Crew member (issue #8) that patrols a fixed path inside the ship until it gets a station
 * (issue #11): then it walks there once, stays and has the role of the item (pilot, operator
 * or engineer).
 *
 * It has attributes (issue #12): `alive`, `energy` and `focus`, and a state (idle, walking,
 * patrolling, interacting, resting, on-fire, dead, dead-burned, dead-in-space) that selects
 * its animation. Dead crew stops moving and has no role.
 */
export class CrewMember {
  private readonly walker;
  private readonly status = createStatus(VITALS);
  private stateName: CrewStateName = 'idle';
  /** Time in the current state, drives the animation. */
  private stateClockMs = 0;
  private mode: CrewMode = 'patrol';
  private route: readonly PxPoint[] = [];
  private station?: CrewStation;
  private activity?: CrewActivity;

  constructor(
    private readonly path: readonly PxPoint[],
    private readonly sprite: Phaser.GameObjects.Sprite,
  ) {
    this.walker = createWalker(path);
    this.applyPose();
  }

  /** Position relative to the ship pivot. */
  get position(): PxPoint {
    return { x: this.walker.x, y: this.walker.y };
  }

  /** Role at the station, only once a healthy crew member stands there. */
  get role(): CrewRole | undefined {
    return this.mode === 'station' && this.status.alive && this.status.condition === 'normal'
      ? this.station?.role
      : undefined;
  }

  get alive(): boolean {
    return this.status.alive;
  }

  /** Energy points. Drops constantly, replenished by dining; 0 = dead. */
  get energy(): number {
    return this.status.energy;
  }

  /** Focus points. Drops constantly, replenished by sleeping. */
  get focus(): number {
    return this.status.focus;
  }

  get state(): CrewStateName {
    return this.stateName;
  }

  /** Sends the crew member to a station: it walks the route (from its position) and stays. */
  assign(route: readonly PxPoint[], station: CrewStation): void {
    this.route = route;
    this.station = station;
    this.mode = 'route';
    this.activity = undefined;
    startRoute(this.walker);
  }

  /**
   * Starts an activity at an item (issue #12): dining restores energy, sleeping restores focus.
   * It only has an effect while the crew member stands still.
   */
  startActivity(activity: CrewActivity): void {
    this.activity = activity;
  }

  stopActivity(): void {
    this.activity = undefined;
  }

  ignite(): void {
    ignite(this.status);
  }

  extinguish(): void {
    extinguish(this.status);
  }

  kill(): void {
    kill(this.status);
  }

  ejectToSpace(): void {
    ejectToSpace(this.status);
  }

  update(dtMs: number): void {
    if (!this.status.alive) {
      this.walker.moving = false;
    } else if (this.mode === 'patrol') {
      stepWalker(this.walker, this.path, dtMs, Gameplay.crewSpeed, Gameplay.crewEndWaitMs);
    } else if (this.mode === 'route') {
      if (stepRoute(this.walker, this.route, dtMs, Gameplay.crewSpeed)) {
        this.mode = 'station';
        if (this.station) this.walker.heading = this.station.heading;
      }
    } else {
      this.walker.moving = false;
    }

    const activity = this.walker.moving ? undefined : this.activity;
    stepStatus(this.status, dtMs, VITALS, activity);
    if (!this.status.alive) this.walker.moving = false;

    const next = crewState(this.status, {
      moving: this.walker.moving,
      patrolling: this.mode === 'patrol',
      activity,
      role: this.role,
    });
    this.stateClockMs = next === this.stateName ? this.stateClockMs + dtMs : 0;
    this.stateName = next;
    this.applyPose();
  }

  private applyPose(): void {
    const { x, y, heading } = this.walker;
    // The art faces down at rotation 0: turn it towards the heading (at a station: the item).
    this.sprite.setPosition(x, y);
    this.sprite.setRotation(crewRotation(this.stateName, heading));
    const frame = crewFrame(this.stateName, this.stateClockMs, this.role, FRAME_DURATIONS);
    if (this.sprite.frame.name !== frame) this.sprite.setFrame(frame);
  }
}
