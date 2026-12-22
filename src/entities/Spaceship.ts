import Phaser from 'phaser';
import { getAtlasFrame, hasAtlasFrame } from '@/atlas/AtlasRegistry';
import { Gameplay, Palette, SPRITE_FACING_DEG, TextureKeys } from '@/config/constants';
import {
  CELL_PX,
  type FrameSizeLookup,
  type SpaceshipBlueprint,
  type SpaceshipLayout,
} from '@/spaceship/blueprintTypes';
import {
  countAttributes,
  drainEnergy,
  fireBlocker,
  flightBlocker,
  regenEnergy,
  trySpendEnergy,
  type Blocker,
  type CrewAttributes,
} from '@/spaceship/attributes';
import { facingAngle } from '@/spaceship/grid';
import { assignStations } from '@/spaceship/navigation';
import { buildSpaceshipLayout } from '@/spaceship/spaceshipBuilder';
import { CrewMember } from './CrewMember';
import type { TurnDirection } from './Ship';
import { SlidingDoor } from './SlidingDoor';

/** Frame sizes of the poer atlas, used to build and validate blueprints. */
export const poerFrameSize: FrameSizeLookup = (name) => {
  if (!hasAtlasFrame(TextureKeys.PoerAtlas, name)) return undefined;
  const { width, height } = getAtlasFrame(TextureKeys.PoerAtlas, name);
  return { w: width, h: height };
};

/**
 * Player ship built from a blueprint (issue #4): platform, hull, rooms and items
 * are separate sprites in one container. Rotates around the platform bounding box
 * centre and has the same flight model as the old single-sprite ship.
 * The art points up (nose = top of the blueprint), like `SPRITE_FACING_DEG` expects.
 */
export class Spaceship extends Phaser.GameObjects.Container {
  shields: number = Gameplay.playerStartShields;
  readonly maxShields: number = Gameplay.playerStartShields;
  /** Energy for shooting and thrusting (issue #11). Engineers at the engine room regenerate it. */
  energy: number = Gameplay.playerMaxEnergy;
  readonly maxEnergy: number = Gameplay.playerMaxEnergy;

  readonly layout: SpaceshipLayout;
  private readonly flames: Phaser.GameObjects.Sprite[] = [];
  private readonly doors: SlidingDoor[] = [];
  private readonly crew: CrewMember[] = [];

  private attrs: CrewAttributes = { crew: 0, pilots: 0, operators: 0, engineers: 0 };
  private gridOverlay?: Phaser.GameObjects.Graphics;
  private invulnerableUntil = 0;
  private lastFiredAt = 0;

  constructor(scene: Phaser.Scene, x: number, y: number, blueprint: SpaceshipBlueprint) {
    super(scene, x, y);
    this.layout = buildSpaceshipLayout(blueprint, poerFrameSize);
    const { size, hullCenter, hullSize } = this.layout;

    const leaves = new Map<number, Partial<Record<-1 | 1, Phaser.GameObjects.Sprite>>>();
    const crewSprites = new Map<number, Phaser.GameObjects.Sprite>();
    for (const placement of this.layout.sprites) {
      const sprite = scene.add.sprite(
        placement.x,
        placement.y,
        TextureKeys.PoerAtlas,
        placement.frame,
      );
      this.add(sprite);
      if (placement.layer === 'flame') {
        sprite.setVisible(false);
        this.flames.push(sprite);
      }
      if (placement.door) {
        const pair = leaves.get(placement.door.index) ?? {};
        pair[placement.door.side] = sprite;
        leaves.set(placement.door.index, pair);
      }
      if (placement.crew) crewSprites.set(placement.crew.index, sprite);
    }

    this.layout.doors.forEach((door, index) => {
      const pair = leaves.get(index);
      const first = pair?.[-1];
      const second = pair?.[1];
      if (first && second) this.doors.push(new SlidingDoor(door, { [-1]: first, 1: second }));
    });
    this.layout.crew.forEach((member, index) => {
      const sprite = crewSprites.get(index);
      if (sprite) this.crew.push(new CrewMember(member.path, sprite));
    });
    this.assignCrewToStations();
    this.attrs = this.countCrew();

    this.setSize(size.w, size.h).setScale(Gameplay.spaceshipScale);
    scene.add.existing(this);
    scene.physics.add.existing(this);

    // Collision: a circle that fits the hull bounds (rotation-proof for arcade physics).
    const radius = Math.min(hullSize.w, hullSize.h) / 2;
    const body = this.arcade;
    body.setCircle(radius, size.w / 2 + hullCenter.x - radius, size.h / 2 + hullCenter.y - radius);
    body.useDamping = true;
    body.setDrag(Gameplay.playerDrag, Gameplay.playerDrag);
    body.setMaxVelocity(Gameplay.playerMaxSpeed, Gameplay.playerMaxSpeed);
    body.setCollideWorldBounds(false);
  }

  /**
   * Sends every station (an item with a role) the closest crew member (issue #11). The
   * assignment is permanent; crew without a station keeps patrolling.
   */
  private assignCrewToStations(): void {
    const stations = this.layout.items.flatMap((item) =>
      item.role && item.interaction ? [{ role: item.role, spot: item.interaction }] : [],
    );
    const starts = this.layout.crew.map((member) => member.path[0] ?? { x: 0, y: 0 });
    const spots = stations.map((station) => station.spot);
    for (const { crew, station, route } of assignStations(this.layout.nav, starts, spots)) {
      const target = stations[station];
      if (!target) continue;
      this.crew[crew]?.assign(route, {
        role: target.role,
        heading: facingAngle(target.spot.facing),
      });
    }
  }

  /** Crew count and roles (issue #11): who stands at a seat, console or the engine room now. */
  get attributes(): CrewAttributes {
    return this.attrs;
  }

  /** Crew members (issue #12), with their attributes and states. */
  get crewMembers(): readonly CrewMember[] {
    return this.crew;
  }

  /** Counts the living crew and their roles (dead crew has none). */
  private countCrew(): CrewAttributes {
    return countAttributes(this.crew.filter((member) => member.alive).map((member) => member.role));
  }

  /** Moves the crew, slides the doors and regenerates energy. Call once per frame. */
  updateInterior(dtMs: number): void {
    for (const member of this.crew) member.update(dtMs);
    const positions = this.crew.filter((member) => member.alive).map((member) => member.position);
    for (const door of this.doors) door.update(dtMs, positions);

    this.attrs = this.countCrew();
    this.energy = regenEnergy(
      this.energy,
      this.maxEnergy,
      this.attrs.engineers,
      dtMs,
      Gameplay.energyRegenPerEngineerPerSec,
    );
  }

  /** Why thrust and steering do not work right now, or undefined when they do. */
  get flightBlocker(): Blocker | undefined {
    return flightBlocker(this.attrs, this.energy);
  }

  /** Why the ship cannot shoot right now, or undefined when it can. */
  get fireBlocker(): Blocker | undefined {
    return fireBlocker(this.attrs, this.energy, Gameplay.energyPerShot);
  }

  /**
   * Debug overlay for the two grids (issue #9): the cell grid (hull cells, blue) and the node
   * grid offset by half a cell (walkable nodes and links, orange; door nodes, red). Returns
   * the new visibility.
   */
  toggleGridOverlay(): boolean {
    if (this.gridOverlay) {
      this.gridOverlay.destroy();
      this.gridOverlay = undefined;
      return false;
    }
    const g = this.scene.add.graphics();
    const { nodes, links } = this.layout.nav;

    g.lineStyle(1, Palette.Hud, 0.4);
    for (const cell of this.layout.hullCells) g.strokeRect(cell.x, cell.y, CELL_PX, CELL_PX);

    g.lineStyle(1, Palette.Thruster, 0.7);
    for (const [a, b] of links) {
      const from = nodes[a];
      const to = nodes[b];
      if (from && to) g.lineBetween(from.x, from.y, to.x, to.y);
    }
    g.fillStyle(Palette.Thruster, 0.9);
    for (const node of nodes) g.fillCircle(node.x, node.y, 1.5);
    g.fillStyle(Palette.Danger, 0.9);
    for (const door of this.layout.doors) g.fillCircle(door.x, door.y, 2.5);

    // Items (issue #10): occupied nodes (red crosses) and interaction nodes (blue rings).
    g.lineStyle(1, Palette.Danger, 0.9);
    for (const item of this.layout.items) {
      for (const n of item.occupied) {
        g.lineBetween(n.x - 2, n.y - 2, n.x + 2, n.y + 2);
        g.lineBetween(n.x - 2, n.y + 2, n.x + 2, n.y - 2);
      }
    }
    g.lineStyle(1, Palette.Hud, 1);
    for (const item of this.layout.items) {
      const spot = item.interaction;
      if (!spot) continue;
      g.strokeCircle(spot.x, spot.y, 3);
      // Short line in the facing direction of the crew member.
      const angle = facingAngle(spot.facing);
      g.lineBetween(
        spot.x + Math.cos(angle) * 3,
        spot.y + Math.sin(angle) * 3,
        spot.x + Math.cos(angle) * 8,
        spot.y + Math.sin(angle) * 8,
      );
    }

    this.add(g);
    this.gridOverlay = g;
    return true;
  }

  private get arcade(): Phaser.Physics.Arcade.Body {
    return this.body as Phaser.Physics.Arcade.Body;
  }

  get isInvulnerable(): boolean {
    return this.scene.time.now < this.invulnerableUntil;
  }

  /** Direction the nose points, as a math angle in degrees (0 = +X). */
  get heading(): number {
    return this.angle + SPRITE_FACING_DEG;
  }

  /**
   * Thrust needs a pilot and drains energy while it is on (issue #11); it switches off when the
   * energy is gone. Returns true when the thrusters run this frame.
   */
  applyThrust(active: boolean, dtMs = 0): boolean {
    const thrusting = active && this.flightBlocker === undefined;
    for (const flame of this.flames) flame.setVisible(thrusting);
    if (!thrusting) {
      this.arcade.setAcceleration(0, 0);
      return false;
    }
    this.energy = drainEnergy(this.energy, (Gameplay.energyPerSecondThrust * dtMs) / 1000);
    const rad = Phaser.Math.DegToRad(this.heading);
    this.arcade.setAcceleration(
      Math.cos(rad) * Gameplay.playerThrust,
      Math.sin(rad) * Gameplay.playerThrust,
    );
    return true;
  }

  /** Steering needs a pilot and some energy (issue #11). */
  steer(direction: TurnDirection): void {
    const turn = this.flightBlocker === undefined ? direction : 0;
    this.arcade.setAngularVelocity(turn * Gameplay.playerTurnRate);
  }

  /**
   * Returns true when a shot was fired this frame: it needs an operator, the cooldown to be
   * over and the energy for one shot (issue #11), which it spends.
   */
  canFire(): boolean {
    if (this.fireBlocker !== undefined) return false;
    if (this.scene.time.now - this.lastFiredAt < Gameplay.fireCooldownMs) {
      return false;
    }
    const left = trySpendEnergy(this.energy, Gameplay.energyPerShot);
    if (left === undefined) return false;
    this.energy = left;
    this.lastFiredAt = this.scene.time.now;
    return true;
  }

  /** Cannon muzzles in world space. */
  getMuzzlePositions(): Phaser.Math.Vector2[] {
    const cos = Math.cos(this.rotation);
    const sin = Math.sin(this.rotation);
    const scale = this.scaleX;
    return this.layout.muzzles.map(
      (m) =>
        new Phaser.Math.Vector2(
          this.x + (m.x * cos - m.y * sin) * scale,
          this.y + (m.x * sin + m.y * cos) * scale,
        ),
    );
  }

  /** Returns true when the hit landed (i.e. the ship was not invulnerable). */
  takeDamage(): boolean {
    if (this.isInvulnerable) return false;

    this.shields = Math.max(0, this.shields - 1);
    this.invulnerableUntil = this.scene.time.now + Gameplay.playerInvulnerableMs;

    this.scene.tweens.add({
      targets: this,
      alpha: { from: 0.2, to: 1 },
      duration: 180,
      repeat: Math.floor(Gameplay.playerInvulnerableMs / 360),
      yoyo: true,
      onComplete: () => this.setAlpha(1),
    });

    this.scene.cameras.main.shake(180, 0.008);
    return true;
  }

  reset(x: number, y: number): void {
    this.shields = this.maxShields;
    this.energy = this.maxEnergy;
    this.invulnerableUntil = 0;
    this.lastFiredAt = 0;
    this.setPosition(x, y).setAngle(0).setAlpha(1);
    this.arcade.setVelocity(0, 0);
    this.arcade.setAcceleration(0, 0);
    this.arcade.setAngularVelocity(0);
    for (const flame of this.flames) flame.setVisible(false);
  }
}
