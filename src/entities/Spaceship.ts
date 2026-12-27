import Phaser from 'phaser';
import { getAtlasFrame, hasAtlasFrame } from '@/atlas/AtlasRegistry';
import {
  CollisionCategory,
  Gameplay,
  Palette,
  SPRITE_FACING_DEG,
  TextureKeys,
} from '@/config/constants';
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
import { computeThrust, type ThrustInput, type ThrustResult } from '@/spaceship/thrusters';
import {
  aliveCount,
  createTileState,
  hitTile,
  isShipLost,
  isTileAlive,
  tileAtPoint,
  type TileState,
} from '@/spaceship/tileBody';
import { CrewMember } from './CrewMember';
import { SlidingDoor } from './SlidingDoor';

/** Label prefix of the Matter body part of a platform tile; followed by the tile index. */
export const TILE_LABEL = 'tile:';

/** Tint of the sprites on a destroyed tile. */
const DESTROYED_TINT = 0x6b2a2a;

/** Force and torque are meant per millisecond squared, accelerations here are per second. */
const PER_MS2 = 1 / 1_000_000;

const NO_INPUT: ThrustInput = { forward: false, turn: 0, strafe: 0 };
const NO_THRUST: ThrustResult = { forward: 0, strafe: 0, turn: 0, fired: [], firing: 0 };

/** Frame sizes of the poer atlas, used to build and validate blueprints. */
export const poerFrameSize: FrameSizeLookup = (name) => {
  if (!hasAtlasFrame(TextureKeys.PoerAtlas, name)) return undefined;
  const { width, height } = getAtlasFrame(TextureKeys.PoerAtlas, name);
  return { w: width, h: height };
};

/**
 * Player ship built from a blueprint (issue #4): platform, hull, rooms and items
 * are separate sprites in one container, placed relative to the platform bounding box centre.
 * The art points up (nose = top of the blueprint), like `SPRITE_FACING_DEG` expects.
 *
 * Physics (issues #14, #15): the ship is one Matter compound body made of a square part per
 * platform tile, so an asteroid hits one specific tile. The container follows the body. The
 * thrusters add their forces to it, see `thrusters.ts`.
 */
export class Spaceship extends Phaser.GameObjects.Container {
  /** Hits left per platform tile (issue #14). */
  readonly tileState: TileState;
  /** Energy for shooting and thrusting (issue #11). Engineers at the engine room regenerate it. */
  energy: number = Gameplay.playerMaxEnergy;
  readonly maxEnergy: number = Gameplay.playerMaxEnergy;

  readonly layout: SpaceshipLayout;
  private readonly flames: { sprite: Phaser.GameObjects.Sprite; thruster: number }[] = [];
  private readonly doors: SlidingDoor[] = [];
  private readonly crew: CrewMember[] = [];
  /** Sprites that sit on a platform tile, per tile index (tinted when the tile is destroyed). */
  private readonly tileSprites: Phaser.GameObjects.Sprite[][];
  private readonly matterBody: MatterJS.BodyType;
  /** Centre of mass of the body relative to the container pivot at angle 0, in world units. */
  private readonly massCentre: { x: number; y: number };

  private attrs: CrewAttributes = { crew: 0, pilots: 0, operators: 0, engineers: 0 };
  private gridOverlay?: Phaser.GameObjects.Graphics;
  private lastFiredAt = 0;
  private thrustInput: ThrustInput = NO_INPUT;
  private thrust: ThrustResult = NO_THRUST;

  constructor(scene: Phaser.Scene, x: number, y: number, blueprint: SpaceshipBlueprint) {
    super(scene, x, y);
    this.layout = buildSpaceshipLayout(blueprint, poerFrameSize);
    const { size } = this.layout;
    this.tileState = createTileState(this.layout.tiles);
    this.tileSprites = this.layout.tiles.map(() => []);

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
      if (placement.rotation !== undefined) sprite.setRotation(placement.rotation);
      if (placement.scale !== undefined) sprite.setScale(placement.scale);
      if (placement.layer === 'flame') {
        sprite.setVisible(false);
        if (placement.thruster) {
          this.flames.push({ sprite, thruster: placement.thruster.index });
        }
      } else if (!placement.door && !placement.crew) {
        const tile = tileAtPoint(this.layout.tiles, placement);
        if (tile !== undefined) this.tileSprites[tile]?.push(sprite);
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

    // One square body part per platform tile (issue #14), welded into a compound body.
    const scale = Gameplay.spaceshipScale;
    const parts = this.layout.tiles.map((tile) =>
      scene.matter.bodies.rectangle(
        x + (tile.x + tile.w / 2) * scale,
        y + (tile.y + tile.h / 2) * scale,
        tile.w * scale,
        tile.h * scale,
        {
          label: `${TILE_LABEL}${tile.index}`,
          collisionFilter: {
            group: 0,
            category: CollisionCategory.Ship,
            mask: CollisionCategory.Asteroid,
          },
        },
      ),
    );
    this.matterBody = scene.matter.body.create({
      parts,
      label: 'spaceship',
      frictionAir: Gameplay.playerFrictionAir,
      friction: 0,
      frictionStatic: 0,
    });
    this.massCentre = { x: this.matterBody.position.x - x, y: this.matterBody.position.y - y };
    scene.matter.world.add(this.matterBody);
    scene.matter.world.on('beforeupdate', this.applyThrusterForces, this);
    scene.matter.world.on('afterupdate', this.afterPhysicsStep, this);
  }

  override destroy(fromScene?: boolean): void {
    if (!fromScene && this.scene) {
      this.scene.matter.world.off('beforeupdate', this.applyThrusterForces, this);
      this.scene.matter.world.off('afterupdate', this.afterPhysicsStep, this);
      this.scene.matter.world.remove(this.matterBody);
    }
    super.destroy(fromScene);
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

    // Body tiles (issue #14): intact in white, destroyed in red. Shown as they are right now.
    for (const tile of this.layout.tiles) {
      const intact = isTileAlive(this.tileState, tile.index);
      g.lineStyle(2, intact ? Palette.Hull : Palette.Danger, intact ? 0.5 : 0.9);
      g.strokeRect(tile.x, tile.y, tile.w, tile.h);
    }
    g.lineStyle(1, Palette.Hud, 0.4);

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

  /** Direction the nose points, as a math angle in degrees (0 = +X). */
  get heading(): number {
    return this.angle + SPRITE_FACING_DEG;
  }

  /** Velocity of the ship in px/s. */
  get velocity(): { x: number; y: number } {
    const v = this.scene.matter.body.getVelocity(this.matterBody);
    return { x: v.x * 60, y: v.y * 60 };
  }

  /**
   * Fires the thrusters for the controls of this frame (issue #15). Thrusters need a pilot and
   * energy (issue #11), every firing thruster drains energy, and one on a destroyed tile does not
   * work (issue #14). Their forces act on the body in every physics step. Returns true when at
   * least one thruster fires.
   */
  fireThrusters(input: ThrustInput, dtMs = 0): boolean {
    this.thrustInput = this.flightBlocker === undefined ? input : NO_INPUT;

    const v = this.velocity;
    const sidewaysSpeed = v.x * Math.cos(this.rotation) + v.y * Math.sin(this.rotation);
    this.thrust = computeThrust(
      this.thrustInput,
      this.layout.thrusters,
      (tile) => isTileAlive(this.tileState, tile),
      sidewaysSpeed,
      {
        forwardAccel: Gameplay.forwardThrusterAccel,
        strafeAccel: Gameplay.strafeThrusterAccel,
        turnAccel: Gameplay.turnThrusterAccel,
        maxStrafeSpeed: Gameplay.maxStrafeSpeedFactor * Gameplay.playerMaxSpeed,
      },
    );

    for (const { sprite, thruster } of this.flames) {
      sprite.setVisible(this.thrust.fired[thruster] ?? false);
    }
    this.energy = drainEnergy(
      this.energy,
      (Gameplay.energyPerThrusterPerSec * this.thrust.firing * dtMs) / 1000,
    );
    return this.thrust.firing > 0;
  }

  /** Matter `beforeupdate`: the thruster forces are cleared after every step, so add them now. */
  private applyThrusterForces(): void {
    const body = this.matterBody;
    const { forward, strafe, turn } = this.thrust;
    const heading = body.angle - Math.PI / 2;
    const accelX = Math.cos(heading) * forward + Math.cos(body.angle) * strafe;
    const accelY = Math.sin(heading) * forward + Math.sin(body.angle) * strafe;
    body.force.x += body.mass * accelX * PER_MS2;
    body.force.y += body.mass * accelY * PER_MS2;
    body.torque += body.inertia * Phaser.Math.DegToRad(turn) * PER_MS2;
  }

  /** Matter `afterupdate`: limit the speeds, damp the rotation and move the sprites with the body. */
  private afterPhysicsStep(): void {
    const { body: bodies } = this.scene.matter;
    const body = this.matterBody;

    const v = bodies.getVelocity(body);
    const maxPerStep = Gameplay.playerMaxSpeed / 60;
    const speed = Math.hypot(v.x, v.y);
    if (speed > maxPerStep) {
      bodies.setVelocity(body, { x: (v.x / speed) * maxPerStep, y: (v.y / speed) * maxPerStep });
    }

    const maxTurnPerStep = Phaser.Math.DegToRad(Gameplay.playerTurnRate) / 60;
    let spin = bodies.getAngularVelocity(body);
    if (this.thrust.turn === 0) spin *= Gameplay.angularDamping;
    bodies.setAngularVelocity(body, Phaser.Math.Clamp(spin, -maxTurnPerStep, maxTurnPerStep));

    const cos = Math.cos(body.angle);
    const sin = Math.sin(body.angle);
    this.setPosition(
      body.position.x - (this.massCentre.x * cos - this.massCentre.y * sin),
      body.position.y - (this.massCentre.x * sin + this.massCentre.y * cos),
    );
    this.setRotation(body.angle);
  }

  /** Intact platform tiles (issue #14) and their total number. */
  get hull(): { intact: number; total: number } {
    return { intact: aliveCount(this.tileState), total: this.layout.tiles.length };
  }

  /** True when a vital tile (pilot's seat) is destroyed: the ship is lost. */
  get isLost(): boolean {
    return isShipLost(this.tileState);
  }

  /** True while the tile is not destroyed. Asteroids fly through destroyed tiles. */
  isTileIntact(index: number): boolean {
    return isTileAlive(this.tileState, index);
  }

  /**
   * An asteroid hit this tile (issue #14). The tile loses its durability, its sprites turn dark
   * red and its thruster stops. Returns true when the hit destroyed the tile, together with the
   * world position of the tile centre. Matter only checks the collision filter of the whole
   * body, not of its parts, so the scene ignores collisions with destroyed tiles
   * (`isTileIntact`) instead of switching the part off.
   */
  hitTile(index: number): { destroyed: boolean; x: number; y: number } {
    const tile = this.layout.tiles[index];
    const destroyed = hitTile(this.tileState, index);
    const cos = Math.cos(this.rotation);
    const sin = Math.sin(this.rotation);
    const cx = tile ? (tile.x + tile.w / 2) * this.scaleX : 0;
    const cy = tile ? (tile.y + tile.h / 2) * this.scaleY : 0;
    const at = { x: this.x + cx * cos - cy * sin, y: this.y + cx * sin + cy * cos };
    if (!destroyed) return { destroyed, ...at };

    for (const sprite of this.tileSprites[index] ?? [])
      sprite.setTint(DESTROYED_TINT).setAlpha(0.6);
    this.scene.cameras.main.shake(180, 0.008);
    return { destroyed, ...at };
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
}
