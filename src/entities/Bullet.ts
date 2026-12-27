import Phaser from 'phaser';
import {
  CollisionCategory,
  Depths,
  Gameplay,
  SPRITE_FACING_DEG,
  SpaceFrames,
  TextureKeys,
} from '@/config/constants';

/** Label of the Matter body of a bullet. */
export const BULLET_LABEL = 'bullet';

/**
 * Pooled projectile: a Matter sensor, so it reports hits but does not push anything. A pooled
 * bullet that is not flying is inactive and removed from the physics world.
 *
 * Extends Matter.Sprite (not Image) because `scene.add.existing` only registers children
 * with the scene's UpdateList when they expose `preUpdate` — that's what drives the
 * lifespan logic below.
 */
export class Bullet extends Phaser.Physics.Matter.Sprite {
  private lifespanMs = 0;
  private inWorld = true;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene.matter.world, x, y, TextureKeys.SpaceAtlas, SpaceFrames.Bullet, {
      label: BULLET_LABEL,
      isSensor: true,
      ignoreGravity: true,
      frictionAir: 0,
      collisionFilter: { category: CollisionCategory.Bullet, mask: CollisionCategory.Asteroid },
    });
    this.setDepth(Depths.Bullets);
    scene.add.existing(this);
    this.deactivate();
  }

  /**
   * `headingDeg` is a math angle (0 = +X); the nose-up sprite is rotated to match. The
   * inherited velocity is in px/s.
   */
  fire(x: number, y: number, headingDeg: number, inheritVx = 0, inheritVy = 0): void {
    if (!this.inWorld) {
      this.world.add(this.body as MatterJS.BodyType);
      this.inWorld = true;
    }
    this.setActive(true).setVisible(true);
    this.setPosition(x, y);
    this.setAngle(headingDeg - SPRITE_FACING_DEG);
    this.lifespanMs = Gameplay.bulletLifespanMs;

    const rad = Phaser.Math.DegToRad(headingDeg);
    // Matter velocities are px per 1/60 s step.
    this.setVelocity(
      (Math.cos(rad) * Gameplay.bulletSpeed + inheritVx * 0.35) / 60,
      (Math.sin(rad) * Gameplay.bulletSpeed + inheritVy * 0.35) / 60,
    );
  }

  deactivate(): void {
    this.setActive(false).setVisible(false);
    if (this.inWorld) {
      this.world.remove(this.body as MatterJS.BodyType);
      this.inWorld = false;
    }
    this.lifespanMs = 0;
  }

  protected override preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    if (!this.active) return;

    // The world is borderless and the camera follows the ship, so bullets only
    // expire by lifespan (no screen-edge culling).
    this.lifespanMs -= delta;
    if (this.lifespanMs <= 0) {
      this.deactivate();
    }
  }
}
