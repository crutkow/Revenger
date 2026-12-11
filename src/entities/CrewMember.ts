import type Phaser from 'phaser';
import { Gameplay } from '@/config/constants';
import type { CrewRole, PxPoint } from '@/spaceship/blueprintTypes';
import { CREW_FRAMES, createWalker, startRoute, stepRoute, stepWalker } from '@/spaceship/crew';

/** Where a crew member works: its role and the direction it faces there (math angle, radians). */
export interface CrewStation {
  role: CrewRole;
  heading: number;
}

type CrewMode = 'patrol' | 'route' | 'station';

/**
 * Crew member (issue #8) that patrols a fixed path inside the ship until it gets a station
 * (issue #11): then it walks there once, stays and has the role of the item (pilot, operator
 * or engineer).
 */
export class CrewMember {
  private readonly walker;
  private stepClockMs = 0;
  private mode: CrewMode = 'patrol';
  private route: readonly PxPoint[] = [];
  private station?: CrewStation;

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

  /** Role at the station, only once the crew member stands there. */
  get role(): CrewRole | undefined {
    return this.mode === 'station' ? this.station?.role : undefined;
  }

  /** Sends the crew member to a station: it walks the route (from its position) and stays. */
  assign(route: readonly PxPoint[], station: CrewStation): void {
    this.route = route;
    this.station = station;
    this.mode = 'route';
    startRoute(this.walker);
  }

  update(dtMs: number): void {
    if (this.mode === 'patrol') {
      stepWalker(this.walker, this.path, dtMs, Gameplay.crewSpeed, Gameplay.crewEndWaitMs);
    } else if (this.mode === 'route') {
      if (stepRoute(this.walker, this.route, dtMs, Gameplay.crewSpeed)) {
        this.mode = 'station';
        if (this.station) this.walker.heading = this.station.heading;
      }
    } else {
      this.walker.moving = false;
    }
    this.stepClockMs = this.walker.moving ? this.stepClockMs + dtMs : 0;
    this.applyPose();
  }

  private applyPose(): void {
    const { x, y, moving } = this.walker;
    // The art is a front view (head on top), so it stays upright relative to the ship.
    this.sprite.setPosition(x, y);
    const frames = CREW_FRAMES.walk;
    const frame = moving
      ? frames[Math.floor(this.stepClockMs / Gameplay.crewStepFrameMs) % frames.length]
      : CREW_FRAMES.idle;
    if (frame && this.sprite.frame.name !== frame) this.sprite.setFrame(frame);
  }
}
